import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { getStorageInfo, importDatabaseBackup } from '@/lib/db';

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const result = await importDatabaseBackup({
      guests: Array.isArray(body.guests) ? body.guests : [],
      settings:
        body.settings && typeof body.settings === 'object'
          ? body.settings
          : undefined,
      mode: body.mode === 'replace' ? 'replace' : 'merge'
    });

    return NextResponse.json({
      ok: true,
      importedCount: result.importedCount,
      guests: result.guests,
      settings: result.settings,
      storageInfo: getStorageInfo()
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to import database backup';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
