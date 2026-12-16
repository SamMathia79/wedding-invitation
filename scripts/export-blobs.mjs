import { list } from '@vercel/blob';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Step 2 — Recover all existing files from Vercel Blob (samer-rafca-media)
 *
 * Usage (once the 30-day Hobby suspension resets or after unlocking on Pro):
 *   node scripts/export-blobs.mjs
 *
 * Automatically reads BLOB_READ_WRITE_TOKEN from process.env or .env.local.
 */
function loadToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return process.env.BLOB_READ_WRITE_TOKEN.trim();
  }
  const envLocalPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envLocalPath)) {
    const lines = fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^BLOB_READ_WRITE_TOKEN\s*=\s*["']?([^"']+)["']?$/);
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

  try {
    do {
      const { blobs, cursor: nextCursor } = await list({
        token,
        cursor,
        limit: 1000
      });

      for (const blob of blobs) {
        const dest = path.join(outDir, blob.pathname);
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

      cursor = nextCursor;
    } while (cursor);

    console.log(
      `\nDone! Downloaded ${downloaded} file(s), skipped ${skipped} existing file(s) into: ${outDir}`
    );
  } catch (err) {
    console.error('\nBlob export stopped:', err?.message || err);
    console.error(
      'Note: If the store is still suspended on Vercel Hobby, wait for the 30-day rolling reset date shown under Vercel -> Storage -> samer-rafca-media (or unlock via Pro) and re-run: node scripts/export-blobs.mjs'
    );
    process.exit(1);
  }
}

main();
