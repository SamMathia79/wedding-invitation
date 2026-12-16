import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { neon } from '@neondatabase/serverless';
import { del, list, put } from '@vercel/blob';
import {
  deleteGuestFromGoogleSheet,
  isGoogleSheetsConfigured,
  readGuestsFromGoogleSheet,
  readSettingsFromGoogleSheet,
  replaceAllGuestsInGoogleSheet,
  saveSettingsToGoogleSheet,
  upsertGuestInGoogleSheet
} from './googleSheets';
import {
  isUpstashConfigured,
  readUpstashDb,
  writeUpstashDb
} from './upstashRedis';
import {
  DEFAULT_SETTINGS,
  Guest,
  RsvpStatus,
  StorageInfo,
  UpsertGuestInput,
  WeddingSettings
} from './types';

let blobStoreSuspended = false;

function getDatabaseUrl(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    undefined
  );
}

export function getStorageInfo(): StorageInfo {
  const hasRedis = isUpstashConfigured();
  const hasDb = Boolean(getDatabaseUrl());
  const hasSheets = isGoogleSheetsConfigured();
  const hasBlob =
    Boolean(process.env.BLOB_READ_WRITE_TOKEN) && !blobStoreSuspended;
  const isVercel = Boolean(process.env.VERCEL);

  return {
    database: hasRedis
      ? 'upstash-redis'
      : hasDb
        ? 'postgres'
        : hasSheets
          ? 'google-sheets'
          : hasBlob
            ? 'vercel-blob'
            : isVercel
              ? 'ephemeral-tmp'
              : 'local-file',
    media: hasBlob ? 'vercel-blob' : isVercel ? 'url-only' : 'local-public',
    isVercel
  };
}

// ==========================================================
// 1. POSTGRES / NEON ADAPTER (When DATABASE_URL is connected)
// ==========================================================
let pgInitialized = false;

async function getSql() {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return null;
  const sql = neon(dbUrl);

  if (!pgInitialized) {
    await sql`
      CREATE TABLE IF NOT EXISTS wedding_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS wedding_guests (
        code TEXT PRIMARY KEY,
        name_en TEXT NOT NULL,
        name_ar TEXT NOT NULL,
        max_seats INTEGER NOT NULL DEFAULT 5,
        status TEXT NOT NULL DEFAULT 'Pending',
        attending_seats INTEGER NOT NULL DEFAULT 0,
        message TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT ''
      )
    `;
    pgInitialized = true;
  }

  return sql;
}

// ==========================================================
// 2. VERCEL BLOB CLOUD JSON ADAPTER + LOCAL DEV FALLBACK
// ==========================================================
interface JsonDbSchema {
  settings: Partial<WeddingSettings>;
  guests: Guest[];
}

function getBlobStatePrefix(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN || 'local';
  const hash = crypto
    .createHash('sha256')
    .update(`samer-rafca-state-${token}`)
    .digest('hex')
    .slice(0, 24);
  return `wedding-db-${hash}/state`;
}

function getLocalDbPath(): string {
  if (process.env.VERCEL) {
    return path.join('/tmp', 'wedding-db.json');
  }
  return path.join(process.cwd(), 'data', 'wedding-db.json');
}

const MEDIA_SETTING_KEYS: (keyof WeddingSettings)[] = [
  'bgCurtain',
  'bgHero',
  'bgWelcome',
  'bgLocation',
  'bgGift',
  'bgVenue',
  'ogImage',
  'musicUrl'
];

function sanitizeSuspendedBlobMedia(
  settings: Partial<WeddingSettings>
): Partial<WeddingSettings> {
  const cleaned: Partial<WeddingSettings> = { ...settings };
  for (const key of MEDIA_SETTING_KEYS) {
    const val = cleaned[key];
    if (typeof val === 'string' && val.includes('blob.vercel-storage.com')) {
      cleaned[key] = DEFAULT_SETTINGS[key];
    }
  }
  return cleaned;
}

async function writeLocalFallbackDb(data: JsonDbSchema): Promise<void> {
  try {
    const dbPath = getLocalDbPath();
    await fs.mkdir(path.dirname(dbPath), { recursive: true });
    await fs.writeFile(dbPath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.warn('Local fallback DB write skipped:', err);
  }
}

async function readJsonDb(): Promise<JsonDbSchema> {
  // 1. Fast NoSQL JSON persistence via Upstash Redis (~2-5ms, 500k free req/mo)
  if (isUpstashConfigured()) {
    const redisDoc = await readUpstashDb();
    if (redisDoc) {
      return {
        settings: sanitizeSuspendedBlobMedia(redisDoc.settings || {}),
        guests: Array.isArray(redisDoc.guests) ? redisDoc.guests : []
      };
    }
  }

  let blobUnavailable = blobStoreSuspended;

  if (process.env.BLOB_READ_WRITE_TOKEN && !blobStoreSuspended) {
    try {
      const prefix = getBlobStatePrefix();
      const { blobs } = await list({ prefix });
      if (blobs.length > 0) {
        const sorted = [...blobs].sort(
          (a, b) =>
            new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
        );
        const res = await fetch(sorted[0].url, { cache: 'no-store' });
        if (res.ok) {
          const parsed = (await res.json()) as JsonDbSchema;
          return {
            settings: parsed.settings || {},
            guests: Array.isArray(parsed.guests) ? parsed.guests : []
          };
        }
        blobUnavailable = true;
        blobStoreSuspended = true;
        console.warn(
          `Blob state URL returned HTTP ${res.status}, using local/default fallback.`
        );
      } else {
        const initial: JsonDbSchema = {
          settings: { ...DEFAULT_SETTINGS },
          guests: []
        };
        await writeJsonDb(initial);
        return initial;
      }
    } catch (error) {
      blobUnavailable = true;
      blobStoreSuspended = true;
      console.warn(
        'Blob store unavailable or suspended, using local/default fallback:',
        error
      );
    }
  }

  const dbPath = getLocalDbPath();
  try {
    const raw = await fs.readFile(dbPath, 'utf8');
    const parsed = JSON.parse(raw) as JsonDbSchema;
    const rawSettings = parsed.settings || {};
    return {
      settings: blobUnavailable
        ? sanitizeSuspendedBlobMedia(rawSettings)
        : rawSettings,
      guests: Array.isArray(parsed.guests) ? parsed.guests : []
    };
  } catch {
    const initial: JsonDbSchema = {
      settings: { ...DEFAULT_SETTINGS },
      guests: []
    };
    await writeLocalFallbackDb(initial);
    return initial;
  }
}

async function writeJsonDb(data: JsonDbSchema): Promise<void> {
  if (isUpstashConfigured()) {
    const ok = await writeUpstashDb({
      settings: data.settings || {},
      guests: Array.isArray(data.guests) ? data.guests : []
    });
    if (ok) return;
  }

  if (process.env.BLOB_READ_WRITE_TOKEN && !blobStoreSuspended) {
    try {
      const prefix = getBlobStatePrefix();
      const { blobs: oldBlobs } = await list({ prefix });
      await put(`${prefix}-${Date.now()}.json`, JSON.stringify(data, null, 2), {
        access: 'public',
        addRandomSuffix: true,
        contentType: 'application/json',
        cacheControlMaxAge: 0
      });
      if (oldBlobs.length > 0) {
        await del(oldBlobs.map((b) => b.url)).catch(() => {});
      }
      return;
    } catch (error) {
      blobStoreSuspended = true;
      console.warn(
        'Blob store unavailable or suspended during write, falling back to local file:',
        error
      );
    }
  }

  await writeLocalFallbackDb(data);
}

// ==========================================================
// 3. PUBLIC REPOSITORY API
// ==========================================================
export function normalizeStatus(status?: string): RsvpStatus {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'confirmed') return 'Confirmed';
  if (s === 'declined') return 'Declined';
  return 'Pending';
}

export async function getSettings(): Promise<WeddingSettings> {
  try {
    const sql = await getSql();
    if (sql) {
      const rows = await sql`SELECT key, value FROM wedding_settings`;
      const merged: WeddingSettings = { ...DEFAULT_SETTINGS };
      for (const row of rows) {
        const k = String(row.key) as keyof WeddingSettings;
        if (k in merged) {
          merged[k] = String(row.value ?? '');
        }
      }
      return blobStoreSuspended
        ? { ...DEFAULT_SETTINGS, ...sanitizeSuspendedBlobMedia(merged) }
        : merged;
    }

    if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
      const sheetSettings = await readSettingsFromGoogleSheet();
      if (sheetSettings && Object.keys(sheetSettings).length > 0) {
        const merged = { ...DEFAULT_SETTINGS, ...sheetSettings };
        return blobStoreSuspended
          ? { ...DEFAULT_SETTINGS, ...sanitizeSuspendedBlobMedia(merged) }
          : merged;
      }
    }

    const db = await readJsonDb();
    return {
      ...DEFAULT_SETTINGS,
      ...db.settings
    };
  } catch (error) {
    console.warn('getSettings fallback to DEFAULT_SETTINGS:', error);
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(
  updates: Partial<WeddingSettings>
): Promise<WeddingSettings> {
  const validKeys = Object.keys(DEFAULT_SETTINGS) as (keyof WeddingSettings)[];
  const filtered: Partial<WeddingSettings> = {};
  for (const key of validKeys) {
    if (updates[key] !== undefined) {
      filtered[key] = String(updates[key]).trim();
    }
  }

  const sql = await getSql();
  if (sql) {
    for (const [key, value] of Object.entries(filtered)) {
      await sql`
        INSERT INTO wedding_settings (key, value)
        VALUES (${key}, ${value ?? ''})
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
      `;
    }
    const next = await getSettings();
    if (isGoogleSheetsConfigured()) {
      await saveSettingsToGoogleSheet(next);
    }
    return next;
  }

  if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
    const current = await getSettings();
    const merged: WeddingSettings = {
      ...DEFAULT_SETTINGS,
      ...current,
      ...filtered
    };
    const ok = await saveSettingsToGoogleSheet(merged);
    if (ok) {
      return merged;
    }
  }

  const db = await readJsonDb();
  db.settings = {
    ...DEFAULT_SETTINGS,
    ...db.settings,
    ...filtered
  };
  await writeJsonDb(db);
  const nextSettings = { ...DEFAULT_SETTINGS, ...db.settings };
  if (isUpstashConfigured() && isGoogleSheetsConfigured()) {
    await saveSettingsToGoogleSheet(nextSettings);
  }
  return nextSettings;
}

export async function listGuests(): Promise<Guest[]> {
  const sql = await getSql();
  if (sql) {
    const rows = await sql`
      SELECT code, name_en, name_ar, max_seats, status, attending_seats, message, updated_at
      FROM wedding_guests
      ORDER BY updated_at DESC, code ASC
    `;
    return rows.map((r) => ({
      code: String(r.code),
      nameEN: String(r.name_en),
      nameAR: String(r.name_ar),
      maxSeats: Number(r.max_seats) || 5,
      status: normalizeStatus(String(r.status)),
      attendingSeats: Number(r.attending_seats) || 0,
      message: String(r.message || ''),
      updatedAt: String(r.updated_at || '')
    }));
  }

  if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
    const sheetGuests = await readGuestsFromGoogleSheet();
    if (sheetGuests !== null) {
      return sheetGuests;
    }
  }

  const db = await readJsonDb();
  return db.guests;
}

export async function getGuestByCode(code: string): Promise<Guest | null> {
  const clean = code.trim();
  if (!clean) return null;

  const sql = await getSql();
  if (sql) {
    const rows = await sql`
      SELECT code, name_en, name_ar, max_seats, status, attending_seats, message, updated_at
      FROM wedding_guests
      WHERE LOWER(code) = LOWER(${clean})
      LIMIT 1
    `;
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      code: String(r.code),
      nameEN: String(r.name_en),
      nameAR: String(r.name_ar),
      maxSeats: Number(r.max_seats) || 5,
      status: normalizeStatus(String(r.status)),
      attendingSeats: Number(r.attending_seats) || 0,
      message: String(r.message || ''),
      updatedAt: String(r.updated_at || '')
    };
  }

  if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
    const sheetGuests = await readGuestsFromGoogleSheet();
    if (sheetGuests !== null) {
      return (
        sheetGuests.find(
          (g) => g.code.trim().toLowerCase() === clean.toLowerCase()
        ) || null
      );
    }
  }

  const db = await readJsonDb();
  return (
    db.guests.find((g) => g.code.trim().toLowerCase() === clean.toLowerCase()) ||
    null
  );
}

export async function upsertGuest(input: UpsertGuestInput): Promise<Guest> {
  const cleanCode = input.code.trim();
  const maxSeats = Math.max(1, Math.min(25, Number(input.maxSeats) || 5));
  const existing = await getGuestByCode(cleanCode);

  const status = input.status
    ? normalizeStatus(input.status)
    : existing?.status || 'Pending';
  const rawAttending =
    input.attendingSeats !== undefined
      ? Number(input.attendingSeats)
      : existing?.attendingSeats ?? 0;
  const attendingSeats =
    status === 'Confirmed'
      ? Math.min(Math.max(1, rawAttending || 1), maxSeats)
      : 0;
  const message =
    input.message !== undefined
      ? String(input.message).slice(0, 500)
      : existing?.message ?? '';
  const updatedAt = new Date().toISOString();

  const record: Guest = {
    code: existing ? existing.code : cleanCode,
    nameEN: input.nameEN.trim(),
    nameAR: (input.nameAR || input.nameEN).trim(),
    maxSeats,
    status,
    attendingSeats,
    message,
    updatedAt
  };

  const sql = await getSql();
  if (sql) {
    if (existing) {
      await sql`
        UPDATE wedding_guests
        SET name_en = ${record.nameEN},
            name_ar = ${record.nameAR},
            max_seats = ${record.maxSeats},
            status = ${record.status},
            attending_seats = ${record.attendingSeats},
            message = ${record.message},
            updated_at = ${record.updatedAt}
        WHERE LOWER(code) = LOWER(${cleanCode})
      `;
    } else {
      await sql`
        INSERT INTO wedding_guests (code, name_en, name_ar, max_seats, status, attending_seats, message, updated_at)
        VALUES (${record.code}, ${record.nameEN}, ${record.nameAR}, ${record.maxSeats}, ${record.status}, ${record.attendingSeats}, ${record.message}, ${record.updatedAt})
      `;
    }
    if (isGoogleSheetsConfigured()) {
      await upsertGuestInGoogleSheet(record);
    }
    return record;
  }

  if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
    const ok = await upsertGuestInGoogleSheet(record);
    if (ok) return record;
  }

  const db = await readJsonDb();
  const idx = db.guests.findIndex(
    (g) => g.code.trim().toLowerCase() === cleanCode.toLowerCase()
  );
  if (idx >= 0) {
    db.guests[idx] = record;
  } else {
    db.guests.push(record);
  }
  await writeJsonDb(db);
  if (isUpstashConfigured() && isGoogleSheetsConfigured()) {
    await upsertGuestInGoogleSheet(record);
  }
  return record;
}

export async function deleteGuest(code: string): Promise<boolean> {
  const cleanCode = code.trim();
  if (!cleanCode) return false;

  const sql = await getSql();
  if (sql) {
    await sql`DELETE FROM wedding_guests WHERE LOWER(code) = LOWER(${cleanCode})`;
    if (isGoogleSheetsConfigured()) {
      await deleteGuestFromGoogleSheet(cleanCode);
    }
    return true;
  }

  if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
    const ok = await deleteGuestFromGoogleSheet(cleanCode);
    if (ok) return true;
  }

  const db = await readJsonDb();
  const before = db.guests.length;
  db.guests = db.guests.filter(
    (g) => g.code.trim().toLowerCase() !== cleanCode.toLowerCase()
  );
  await writeJsonDb(db);
  if (isUpstashConfigured() && isGoogleSheetsConfigured()) {
    await deleteGuestFromGoogleSheet(cleanCode);
  }
  return db.guests.length < before;
}

export async function submitRsvp(params: {
  code?: string;
  guestName?: string;
  phone?: string;
  status: 'Confirmed' | 'Declined';
  attendingSeats: number;
  message: string;
}): Promise<
  | { ok: true; guest: Guest; sheetSynced: boolean }
  | { ok: false; error: 'DEADLINE_PASSED' | 'NAME_REQUIRED' }
> {
  const settings = await getSettings();
  const now = new Date();
  const deadline = new Date(
    settings.rsvpDeadlineIso || DEFAULT_SETTINGS.rsvpDeadlineIso
  );
  if (now > deadline) {
    return { ok: false, error: 'DEADLINE_PASSED' };
  }

  const maxPlus = Math.max(
    1,
    Math.min(10, Number(settings.maxPlusGuests) || 4)
  );
  const globalMaxSeats = maxPlus + 1;

  const cleanCode = String(params.code || '').trim();
  const existing = cleanCode ? await getGuestByCode(cleanCode) : null;

  const status: RsvpStatus =
    params.status === 'Confirmed' ? 'Confirmed' : 'Declined';
  const phone = String(params.phone || '').trim();
  const message = String(params.message || '').trim().slice(0, 500);
  const updatedAt = now.toISOString();

  if (existing) {
    const allowedMax = Math.max(
      existing.maxSeats || globalMaxSeats,
      globalMaxSeats
    );
    const attendingSeats =
      status === 'Confirmed'
        ? Math.min(Math.max(1, Number(params.attendingSeats) || 1), allowedMax)
        : 0;
    const providedName = String(params.guestName || '').trim();

    const updated: Guest = {
      ...existing,
      nameEN: providedName || existing.nameEN,
      nameAR: providedName || existing.nameAR,
      maxSeats: allowedMax,
      status,
      attendingSeats,
      message,
      updatedAt
    };

    const sql = await getSql();
    if (sql) {
      await sql`
        UPDATE wedding_guests
        SET name_en = ${updated.nameEN},
            name_ar = ${updated.nameAR},
            max_seats = ${updated.maxSeats},
            status = ${updated.status},
            attending_seats = ${updated.attendingSeats},
            message = ${updated.message},
            updated_at = ${updated.updatedAt}
        WHERE LOWER(code) = LOWER(${existing.code})
      `;
      const sheetSynced = isGoogleSheetsConfigured()
        ? await upsertGuestInGoogleSheet(updated, phone)
        : false;
      return { ok: true, guest: updated, sheetSynced };
    }

    if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
      const sheetSynced = await upsertGuestInGoogleSheet(updated, phone);
      if (sheetSynced) {
        return { ok: true, guest: updated, sheetSynced: true };
      }
    }

    const db = await readJsonDb();
    const idx = db.guests.findIndex(
      (g) => g.code.trim().toLowerCase() === existing.code.toLowerCase()
    );
    if (idx >= 0) {
      db.guests[idx] = updated;
      await writeJsonDb(db);
    }
    const sheetSynced =
      isUpstashConfigured() && isGoogleSheetsConfigured()
        ? await upsertGuestInGoogleSheet(updated, phone)
        : false;
    return { ok: true, guest: updated, sheetSynced };
  }

  const guestName = String(params.guestName || '').trim();
  if (!guestName) {
    return { ok: false, error: 'NAME_REQUIRED' };
  }

  const newCode = `w-${crypto.randomBytes(3).toString('hex')}`;
  const attendingSeats =
    status === 'Confirmed'
      ? Math.min(
          Math.max(1, Number(params.attendingSeats) || 1),
          globalMaxSeats
        )
      : 0;

  const created: Guest = {
    code: newCode,
    nameEN: guestName,
    nameAR: guestName,
    maxSeats: globalMaxSeats,
    status,
    attendingSeats,
    message,
    updatedAt
  };

  const sql = await getSql();
  if (sql) {
    await sql`
      INSERT INTO wedding_guests (code, name_en, name_ar, max_seats, status, attending_seats, message, updated_at)
      VALUES (${created.code}, ${created.nameEN}, ${created.nameAR}, ${created.maxSeats}, ${created.status}, ${created.attendingSeats}, ${created.message}, ${created.updatedAt})
    `;
    const sheetSynced = isGoogleSheetsConfigured()
      ? await upsertGuestInGoogleSheet(created, phone)
      : false;
    return { ok: true, guest: created, sheetSynced };
  }

  if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
    const sheetSynced = await upsertGuestInGoogleSheet(created, phone);
    if (sheetSynced) {
      return { ok: true, guest: created, sheetSynced: true };
    }
  }

  const db = await readJsonDb();
  db.guests.unshift(created);
  await writeJsonDb(db);
  const sheetSynced =
    isUpstashConfigured() && isGoogleSheetsConfigured()
      ? await upsertGuestInGoogleSheet(created, phone)
      : false;
  return { ok: true, guest: created, sheetSynced };
}

export async function importDatabaseBackup(payload: {
  guests?: Partial<Guest>[];
  settings?: Partial<WeddingSettings>;
  mode?: 'merge' | 'replace';
}): Promise<{
  importedCount: number;
  guests: Guest[];
  settings: WeddingSettings;
}> {
  const mode = payload.mode === 'replace' ? 'replace' : 'merge';
  const incomingRaw = Array.isArray(payload.guests) ? payload.guests : [];

  const normalizedIncoming: Guest[] = incomingRaw
    .map((g, idx) => {
      const nameEN = String(g.nameEN || g.nameAR || '').trim();
      if (!nameEN) return null;
      const nameAR = String(g.nameAR || nameEN).trim() || nameEN;
      const code =
        String(g.code || '').trim() ||
        `imp-${crypto.randomBytes(2).toString('hex')}-${idx + 1}`;
      const status = normalizeStatus(g.status);
      const attendingSeats =
        status === 'Confirmed'
          ? Math.max(1, Number(g.attendingSeats) || 1)
          : 0;
      const maxSeats = Math.max(
        attendingSeats || 1,
        Number(g.maxSeats) || 5
      );
      return {
        code,
        nameEN,
        nameAR,
        maxSeats,
        status,
        attendingSeats,
        message: String(g.message || '').slice(0, 500),
        updatedAt: String(g.updatedAt || new Date().toISOString())
      } satisfies Guest;
    })
    .filter((g): g is Guest => g !== null);

  // 1. Optional settings import (sanitizing suspended Blob URLs automatically)
  if (payload.settings && Object.keys(payload.settings).length > 0) {
    const cleanSettings = sanitizeSuspendedBlobMedia(payload.settings);
    await saveSettings(cleanSettings);
  }

  const sql = await getSql();
  if (sql) {
    if (mode === 'replace') {
      await sql`DELETE FROM wedding_guests`;
    }
    for (const g of normalizedIncoming) {
      await sql`
        INSERT INTO wedding_guests (code, name_en, name_ar, max_seats, status, attending_seats, message, updated_at)
        VALUES (${g.code}, ${g.nameEN}, ${g.nameAR}, ${g.maxSeats}, ${g.status}, ${g.attendingSeats}, ${g.message}, ${g.updatedAt})
        ON CONFLICT (code) DO UPDATE SET
          name_en = EXCLUDED.name_en,
          name_ar = EXCLUDED.name_ar,
          max_seats = EXCLUDED.max_seats,
          status = EXCLUDED.status,
          attending_seats = EXCLUDED.attending_seats,
          message = EXCLUDED.message,
          updated_at = EXCLUDED.updated_at
      `;
    }
    const allGuests = await listGuests();
    if (isGoogleSheetsConfigured()) {
      await replaceAllGuestsInGoogleSheet([...allGuests].reverse());
    }
    return {
      importedCount: normalizedIncoming.length,
      guests: allGuests,
      settings: await getSettings()
    };
  }

  if (!isUpstashConfigured() && isGoogleSheetsConfigured()) {
    const current = mode === 'replace' ? [] : await listGuests();
    const byCode = new Map<string, Guest>();
    [...current].reverse().forEach((g) => byCode.set(g.code.toLowerCase(), g));
    normalizedIncoming.forEach((g) => byCode.set(g.code.toLowerCase(), g));
    const finalChronological = Array.from(byCode.values());
    await replaceAllGuestsInGoogleSheet(finalChronological);
    return {
      importedCount: normalizedIncoming.length,
      guests: [...finalChronological].reverse(),
      settings: await getSettings()
    };
  }

  const db = await readJsonDb();
  const byCode = new Map<string, Guest>();
  if (mode !== 'replace') {
    db.guests.forEach((g) => byCode.set(g.code.toLowerCase(), g));
  }
  normalizedIncoming.forEach((g) => byCode.set(g.code.toLowerCase(), g));
  db.guests = Array.from(byCode.values());
  await writeJsonDb(db);
  if (isUpstashConfigured() && isGoogleSheetsConfigured()) {
    await replaceAllGuestsInGoogleSheet([...db.guests].reverse());
  }

  return {
    importedCount: normalizedIncoming.length,
    guests: db.guests,
    settings: await getSettings()
  };
}
