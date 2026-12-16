import { DEFAULT_SETTINGS, Guest, RsvpStatus, WeddingSettings } from './types';

const DEFAULT_TAB_NAME = 'Website RSVPs';
const SETTINGS_TAB_NAME = 'Website Settings';

const RSVP_HEADERS = [
  'Timestamp',
  'Guest Name',
  'Arabic Name',
  'Attendance',
  'Party Size',
  'Max Seats',
  'Phone',
  'Notes',
  'Guest Code'
];

function extractSpreadsheetId(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return urlMatch ? urlMatch[1] : trimmed;
}

export function getGoogleSheetConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const refreshToken = (process.env.GOOGLE_REFRESH_TOKEN || '').trim();
  const spreadsheetId = extractSpreadsheetId(
    process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID
  );
  const tabName = (process.env.GOOGLE_SHEET_TAB || DEFAULT_TAB_NAME).trim();

  return {
    clientId,
    clientSecret,
    refreshToken,
    spreadsheetId,
    tabName,
    settingsTabName: SETTINGS_TAB_NAME,
    configured: Boolean(
      clientId && clientSecret && refreshToken && spreadsheetId
    )
  };
}

export function isGoogleSheetsConfigured(): boolean {
  return getGoogleSheetConfig().configured;
}

async function getGoogleAccessToken(): Promise<string> {
  const { clientId, clientSecret, refreshToken } = getGoogleSheetConfig();
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    }),
    cache: 'no-store'
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Google OAuth2 token refresh failed (${res.status}): ${errText}`
    );
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('No access_token returned from Google OAuth2');
  }
  return data.access_token;
}

async function ensureTabAndHeader(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  headers: string[]
): Promise<void> {
  const endCol = String.fromCharCode(64 + headers.length);
  const checkRange = encodeURIComponent(`'${tabName}'!A1:${endCol}1`);
  const checkRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${checkRange}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store'
    }
  );

  if (checkRes.ok) {
    const data = (await checkRes.json()) as { values?: string[][] };
    if (data.values && data.values.length > 0) {
      return;
    }
  } else {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: tabName } } }]
        })
      }
    ).catch(() => {});
  }

  const headerRange = encodeURIComponent(`'${tabName}'!A1:${endCol}1`);
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${headerRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values: [headers] })
    }
  );
}

function guestToRow(guest: Guest, phone = ''): (string | number)[] {
  return [
    guest.updatedAt || new Date().toISOString(),
    guest.nameEN,
    guest.nameAR || guest.nameEN,
    guest.status,
    guest.attendingSeats,
    guest.maxSeats || 5,
    phone,
    guest.message || '',
    guest.code
  ];
}

function parseRowsToGuests(rows: string[][]): Guest[] {
  const byKey = new Map<string, Guest>();

  rows.forEach((r, idx) => {
    // Support both 7-column legacy rows and 9-column full rows
    const isNineCol = r.length >= 8;
    const timestamp = String(r[0] || '').trim();
    const nameEN = String(r[1] || '').trim();
    if (!nameEN) return;

    const nameAR = isNineCol
      ? String(r[2] || nameEN).trim() || nameEN
      : nameEN;
    const rawStatus = String(isNineCol ? r[3] || '' : r[2] || '').trim();
    const status: RsvpStatus =
      rawStatus === 'Confirmed'
        ? 'Confirmed'
        : rawStatus === 'Declined'
          ? 'Declined'
          : 'Pending';
    const partySize = Math.max(
      0,
      Number(isNineCol ? r[4] : r[3]) || 0
    );
    const maxSeats = Math.max(
      1,
      Number(isNineCol ? r[5] : Math.max(5, partySize)) || 5
    );
    const phone = String(isNineCol ? r[6] || '' : r[4] || '').trim();
    const notes = String(isNineCol ? r[7] || '' : r[5] || '').trim();
    const code =
      String(isNineCol ? r[8] || '' : r[6] || '').trim() || `sheet-${idx + 1}`;

    const combinedNotes =
      phone && !notes.includes(phone)
        ? notes
          ? `[${phone}] ${notes}`
          : `[${phone}]`
        : notes;

    byKey.set(code.toLowerCase(), {
      code,
      nameEN,
      nameAR,
      maxSeats: Math.max(maxSeats, partySize),
      status,
      attendingSeats: status === 'Confirmed' ? partySize : 0,
      message: combinedNotes,
      updatedAt: timestamp
    });
  });

  return Array.from(byKey.values());
}

async function overwriteAllGuestsInSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  guests: Guest[]
): Promise<void> {
  await ensureTabAndHeader(accessToken, spreadsheetId, tabName, RSVP_HEADERS);

  const clearRange = encodeURIComponent(`'${tabName}'!A2:I`);
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${clearRange}:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (guests.length === 0) return;

  const writeRange = encodeURIComponent(`'${tabName}'!A2:I`);
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${writeRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        values: guests.map((g) => guestToRow(g))
      })
    }
  );
}

export async function readGuestsFromGoogleSheet(): Promise<Guest[] | null> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) return null;

  try {
    const accessToken = await getGoogleAccessToken();
    await ensureTabAndHeader(
      accessToken,
      cfg.spreadsheetId,
      cfg.tabName,
      RSVP_HEADERS
    );

    const range = encodeURIComponent(`'${cfg.tabName}'!A2:I`);
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cfg.spreadsheetId}/values/${range}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store'
      }
    );

    if (!res.ok) return null;
    const data = (await res.json()) as { values?: string[][] };
    const rows = data.values || [];
    if (rows.length === 0) return [];

    return parseRowsToGuests(rows).reverse();
  } catch (error) {
    console.warn('Failed reading RSVPs from Google Sheet:', error);
    return null;
  }
}

export async function upsertGuestInGoogleSheet(
  guest: Guest,
  phone = ''
): Promise<boolean> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) return false;

  try {
    const accessToken = await getGoogleAccessToken();
    await ensureTabAndHeader(
      accessToken,
      cfg.spreadsheetId,
      cfg.tabName,
      RSVP_HEADERS
    );

    const existing = await readGuestsFromGoogleSheet();
    if (!existing) {
      // Fallback: simple append
      const range = encodeURIComponent(`'${cfg.tabName}'!A:I`);
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${cfg.spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [guestToRow(guest, phone)] })
        }
      );
      return res.ok;
    }

    // Chronological order in sheet (oldest top, newest bottom)
    const chronological = [...existing].reverse();
    const idx = chronological.findIndex(
      (g) => g.code.trim().toLowerCase() === guest.code.trim().toLowerCase()
    );
    const mergedGuest: Guest = {
      ...guest,
      message:
        phone && !(guest.message || '').includes(phone)
          ? guest.message
            ? `[${phone}] ${guest.message}`
            : `[${phone}]`
          : guest.message
    };

    if (idx >= 0) {
      chronological[idx] = mergedGuest;
      await overwriteAllGuestsInSheet(
        accessToken,
        cfg.spreadsheetId,
        cfg.tabName,
        chronological
      );
    } else {
      const range = encodeURIComponent(`'${cfg.tabName}'!A:I`);
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${cfg.spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [guestToRow(mergedGuest, phone)] })
        }
      );
      return res.ok;
    }

    return true;
  } catch (error) {
    console.warn('Google Sheets upsert failed:', error);
    return false;
  }
}

export async function replaceAllGuestsInGoogleSheet(
  guests: Guest[]
): Promise<boolean> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) return false;

  try {
    const accessToken = await getGoogleAccessToken();
    await overwriteAllGuestsInSheet(
      accessToken,
      cfg.spreadsheetId,
      cfg.tabName,
      guests
    );
    return true;
  } catch (error) {
    console.warn('Google Sheets bulk replace failed:', error);
    return false;
  }
}

export async function deleteGuestFromGoogleSheet(
  code: string
): Promise<boolean> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) return false;

  try {
    const accessToken = await getGoogleAccessToken();
    const existing = await readGuestsFromGoogleSheet();
    if (!existing) return false;

    const chronological = [...existing]
      .reverse()
      .filter((g) => g.code.trim().toLowerCase() !== code.trim().toLowerCase());

    await overwriteAllGuestsInSheet(
      accessToken,
      cfg.spreadsheetId,
      cfg.tabName,
      chronological
    );
    return true;
  } catch (error) {
    console.warn('Google Sheets delete failed:', error);
    return false;
  }
}

export async function appendRsvpToGoogleSheet(params: {
  timestamp?: string;
  guestName: string;
  nameAR?: string;
  attendance: RsvpStatus;
  partySize: number;
  maxSeats?: number;
  phone?: string;
  notes?: string;
  code?: string;
}): Promise<boolean> {
  return upsertGuestInGoogleSheet(
    {
      code: params.code || `w-${Date.now().toString(36)}`,
      nameEN: params.guestName,
      nameAR: params.nameAR || params.guestName,
      maxSeats: params.maxSeats || Math.max(5, params.partySize),
      status: params.attendance,
      attendingSeats: params.attendance === 'Confirmed' ? params.partySize : 0,
      message: params.notes || '',
      updatedAt: params.timestamp || new Date().toISOString()
    },
    params.phone || ''
  );
}

export async function readSettingsFromGoogleSheet(): Promise<Partial<WeddingSettings> | null> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) return null;

  try {
    const accessToken = await getGoogleAccessToken();
    const range = encodeURIComponent(`'${cfg.settingsTabName}'!A2:B`);
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cfg.spreadsheetId}/values/${range}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store'
      }
    );

    if (!res.ok) return null;
    const data = (await res.json()) as { values?: string[][] };
    const rows = data.values || [];
    if (rows.length === 0) return {};

    const settings: Partial<WeddingSettings> = {};
    for (const r of rows) {
      const k = String(r[0] || '').trim() as keyof WeddingSettings;
      if (k && k in DEFAULT_SETTINGS) {
        settings[k] = String(r[1] ?? '');
      }
    }
    return settings;
  } catch {
    return null;
  }
}

export async function saveSettingsToGoogleSheet(
  settings: WeddingSettings
): Promise<boolean> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) return false;

  try {
    const accessToken = await getGoogleAccessToken();
    await ensureTabAndHeader(
      accessToken,
      cfg.spreadsheetId,
      cfg.settingsTabName,
      ['Key', 'Value']
    );

    const rows = (
      Object.keys(DEFAULT_SETTINGS) as (keyof WeddingSettings)[]
    ).map((k) => [k, String(settings[k] ?? '')]);

    const writeRange = encodeURIComponent(`'${cfg.settingsTabName}'!A2:B`);
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cfg.spreadsheetId}/values/${writeRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: rows })
      }
    );
    return res.ok;
  } catch (error) {
    console.warn('Google Sheets settings save failed:', error);
    return false;
  }
}
