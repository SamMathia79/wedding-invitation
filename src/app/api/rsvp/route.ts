import { NextRequest, NextResponse } from 'next/server';
import { submitRsvp } from '@/lib/db';
import { appendRsvpToGoogleSheet } from '@/lib/googleSheets';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const code = String(body.code || '').trim();
    const guestName = String(body.guestName || '').trim();
    const status = body.status === 'Confirmed' ? 'Confirmed' : 'Declined';
    const attendingSeats = Number(body.attendingSeats) || 0;
    const phone = String(body.phone || '').trim();
    const message = String(body.message || '');

    const result = await submitRsvp({
      code,
      guestName,
      status,
      attendingSeats,
      message
    });

    if (!result.ok) {
      const statusCode = result.error === 'DEADLINE_PASSED' ? 403 : 400;
      return NextResponse.json(result, { status: statusCode });
    }

    // Step 4: Append RSVP row directly to Google Sheets ('Website RSVPs' tab) when configured
    const sheetSynced = await appendRsvpToGoogleSheet({
      timestamp: result.guest.updatedAt || new Date().toISOString(),
      guestName: result.guest.nameEN,
      attendance: result.guest.status,
      partySize: result.guest.attendingSeats,
      phone,
      notes: result.guest.message,
      code: result.guest.code
    });

    return NextResponse.json({
      ok: true,
      status: result.guest.status,
      attendingSeats: result.guest.attendingSeats,
      guest: result.guest,
      sheetSynced
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
