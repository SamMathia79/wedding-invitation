import { NextResponse } from 'next/server';
import { list } from '@vercel/blob';
import { isAdminAuthenticated } from '@/lib/auth';
import { getStorageInfo, importDatabaseBackup } from '@/lib/db';

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { ok: false, error: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'BLOB_READ_WRITE_TOKEN is not set on this deployment, so the old Blob store cannot be queried directly.'
      },
      { status: 400 }
    );
  }

  try {
    const { blobs } = await list({ prefix: 'wedding-db-' });
    if (blobs.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'No wedding-db state snapshot found in the connected Blob store.'
        },
        { status: 404 }
      );
    }

    const sorted = [...blobs].sort(
      (a, b) =>
        new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
    );
    const latest = sorted[0];
    const kb = (latest.size / 1024).toFixed(1);
    const savedAt = new Date(latest.uploadedAt).toLocaleString('en-GB', {
      timeZone: 'Asia/Beirut'
    });

    const res = await fetch(latest.url, { cache: 'no-store' });
    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Found your old DB snapshot (${latest.pathname}, ${kb} KB, saved ${savedAt} Beirut time), but Vercel Blob returned HTTP ${res.status} ("store is blocked / suspended"). As soon as your 30-day Hobby window resets in Vercel -> Storage -> samer-rafca-media (or you unlock via Pro), click this button again to pull all entries in 1 second!`
        },
        { status: 423 }
      );
    }

    const parsed = await res.json();
    const result = await importDatabaseBackup({
      guests: Array.isArray(parsed.guests) ? parsed.guests : [],
      settings:
        parsed.settings && typeof parsed.settings === 'object'
          ? parsed.settings
          : undefined,
      mode: 'merge'
    });

    return NextResponse.json({
      ok: true,
      importedCount: result.importedCount,
      snapshotPath: latest.pathname,
      snapshotSavedAt: savedAt,
      guests: result.guests,
      settings: result.settings,
      storageInfo: getStorageInfo()
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed querying old Blob store';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
