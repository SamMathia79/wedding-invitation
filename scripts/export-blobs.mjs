import { list } from '@vercel/blob';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Step 2 — Recover all existing files & old Wedding DB from Vercel Blob (samer-rafca-media)
 *
 * Usage (once the 30-day Hobby suspension resets or after unlocking on Pro):
 *   node scripts/export-blobs.mjs
 *
 * Automatically reads BLOB_READ_WRITE_TOKEN from process.env or .env.local,
 * downloads all media + JSON DB snapshots into ./recovered-blobs/, and saves
 * the newest database snapshot as ./recovered-blobs/LATEST-WEDDING-DB.json
 * ready to upload via /admin -> "Import Old DB (.xlsx / .json)".
 */
function loadToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return process.env.BLOB_READ_WRITE_TOKEN.trim();
  }
  const envLocalPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envLocalPath)) {
    const lines = fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(
        /^BLOB_READ_WRITE_TOKEN\s*=\s*["']?([^"']+)["']?$/
      );
      if (match) return match[1].trim();
    }
  }
  return '';
}

async function main() {
  const token = loadToken();
  if (!token) {
    console.error(
      'Missing BLOB_READ_WRITE_TOKEN. Set it in your shell or in .env.local before running this script.'
    );
    process.exit(1);
  }

  const outDir = path.resolve(process.cwd(), 'recovered-blobs');
  fs.mkdirSync(outDir, { recursive: true });

  let cursor;
  let downloaded = 0;
  let skipped = 0;
  const allBlobs = [];

  try {
    do {
      const { blobs, cursor: nextCursor } = await list({
        token,
        cursor,
        limit: 1000
      });
      allBlobs.push(...blobs);
      cursor = nextCursor;
    } while (cursor);

    // Always download the small wedding-db state-*.json files FIRST before large media files!
    allBlobs.sort((a, b) => {
      const aIsDb = /wedding-db-.*\/state.*\.json$/i.test(a.pathname) ? 0 : 1;
      const bIsDb = /wedding-db-.*\/state.*\.json$/i.test(b.pathname) ? 0 : 1;
      if (aIsDb !== bIsDb) return aIsDb - bIsDb;
      return (
        new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      );
    });

    const stateJsonBlobs = [];
    for (const blob of allBlobs) {
      const dest = path.join(outDir, blob.pathname);
      if (/wedding-db-.*\/state.*\.json$/i.test(blob.pathname)) {
        stateJsonBlobs.push({ ...blob, localPath: dest });
      }

      if (fs.existsSync(dest) && fs.statSync(dest).size === blob.size) {
        skipped++;
        console.log(`Skipped (already downloaded): ${blob.pathname}`);
        continue;
      }

      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const res = await fetch(blob.url);
      if (!res.ok) {
        throw new Error(
          `Failed to download ${blob.pathname} (${blob.url}): HTTP ${res.status}`
        );
      }
      fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      downloaded++;
      console.log(
        `Downloaded [${downloaded}]: ${blob.pathname} (${(blob.size / 1024).toFixed(1)} KB)`
      );
    }

    console.log(
      `\nDone! Downloaded ${downloaded} file(s), skipped ${skipped} existing file(s) into: ${outDir}`
    );

    if (stateJsonBlobs.length > 0) {
      stateJsonBlobs.sort(
        (a, b) =>
          new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      );
      const newest = stateJsonBlobs[0];
      const latestOut = path.join(outDir, 'LATEST-WEDDING-DB.json');
      fs.copyFileSync(newest.localPath, latestOut);
      try {
        const parsed = JSON.parse(fs.readFileSync(latestOut, 'utf8'));
        const guestCount = Array.isArray(parsed.guests)
          ? parsed.guests.length
          : 0;
        console.log(
          `\nExtracted latest old DB snapshot (${guestCount} guest entries) -> ${latestOut}`
        );
        console.log(
          'To import into your new DB: open /admin and click "Import Old DB (.xlsx / .json)", then select LATEST-WEDDING-DB.json!'
        );
      } catch {
        console.log(`\nSaved latest DB snapshot -> ${latestOut}`);
      }
    }
  } catch (err) {
    console.error('\nBlob export stopped:', err?.message || err);
    console.error(
      'Note: Your samer-rafca-media store is currently in Vercel Hobby suspended state (~36.3 MB / 34 files). Once the 30-day rolling reset clears (or after unlocking via Pro), re-run: node scripts/export-blobs.mjs'
    );
    process.exit(1);
  }
}

main();
