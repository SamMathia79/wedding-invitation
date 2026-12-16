import { Guest, RsvpStatus } from './types';

const DEFAULT_TAB_NAME = 'Website RSVPs';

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
    throw new Error(`Google OAuth2 token refresh failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('No access_token returned from Google OAuth2');
  }
  return data.access_token;
}

async function ensureRsvpTabAndHeader(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<void> {
  const checkRange = encodeURIComponent(`'${tabName}'!A1:G1`);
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
    // Attempt to create the tab if it does not exist yet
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

  // Seed header row
  const headerRange = encodeURIComponent(`'${tabName}'!A1:G1`);
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${headerRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        values: [
          [
            'Timestamp',
            'Guest Name',
            'Attendance',
            'Party Size',
            'Phone',
            'Notes',
            'Guest Code'
          ]
        ]
      })
    }
  );
}

export async function appendRsvpToGoogleSheet(params: {
  timestamp?: string;
  guestName: string;
  attendance: RsvpStatus;
  partySize: number;
  phone?: string;
  notes?: string;
  code?: string;
}): Promise<boolean> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) {
    return false;
  }

  try {
    const accessToken = await getGoogleAccessToken();
    await ensureRsvpTabAndHeader(accessToken, cfg.spreadsheetId, cfg.tabName);

    const range = encodeURIComponent(`'${cfg.tabName}'!A:G`);
    const timestamp = params.timestamp || new Date().toISOString();
    const row = [
      timestamp,
      params.guestName,
      params.attendance,
      params.partySize,
      params.phone || '',
      params.notes || '',
      params.code || ''
    ];

    const appendRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cfg.spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: [row] })
      }
    );

    if (!appendRes.ok) {
      const errBody = await appendRes.text();
      console.warn(
        `Google Sheets append failed (${appendRes.status}): ${errBody}`
      );
      return false;
    }

    return true;
  } catch (error) {
    console.warn('Google Sheets RSVP sync skipped/failed:', error);
    return false;
  }
}

export async function readGuestsFromGoogleSheet(): Promise<Guest[] | null> {
  const cfg = getGoogleSheetConfig();
  if (!cfg.configured) return null;

  try {
    const accessToken = await getGoogleAccessToken();
    const range = encodeURIComponent(`'${cfg.tabName}'!A2:G`);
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

    // Deduplicate keeping the latest row per Guest Code (or Guest Name if no code)
    const byKey = new Map<string, Guest>();
    rows.forEach((r, idx) => {
      const timestamp = String(r[0] || '').trim();
      const name = String(r[1] || '').trim();
      if (!name) return;
      const rawStatus = String(r[2] || '').trim();
      const status: RsvpStatus =
        rawStatus === 'Confirmed'
          ? 'Confirmed'
          : rawStatus === 'Declined'
            ? 'Declined'
            : 'Pending';
      const partySize = Math.max(0, Number(r[3]) || 0);
      const phone = String(r[4] || '').trim();
      const notes = String(r[5] || '').trim();
      const code = String(r[6] || '').trim() || `sheet-${idx + 1}`;
      const combinedNotes = phone
        ? notes
          ? `[${phone}] ${notes}`
          : `[${phone}]`
        : notes;

      const key = code.toLowerCase();
      byKey.set(key, {
        code,
        nameEN: name,
        nameAR: name,
        maxSeats: Math.max(5, partySize),
        status,
        attendingSeats: status === 'Confirmed' ? partySize : 0,
        message: combinedNotes,
        updatedAt: timestamp
      });
    });

    return Array.from(byKey.values()).reverse();
  } catch (error) {
    console.warn('Failed reading RSVPs from Google Sheet:', error);
    return null;
  }
}
