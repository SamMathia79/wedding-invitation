import type { Metadata } from 'next';
import AdminClient from '@/components/AdminClient';
import { isAdminAuthenticated } from '@/lib/auth';
import { getSettings, getStorageInfo, listGuests } from '@/lib/db';
import { DEFAULT_SETTINGS, Guest, WeddingSettings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Wedding Admin — Samer & Rafca',
  robots: { index: false, follow: false }
};

export default async function AdminPage() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return <AdminClient initialAuthenticated={false} />;
  }

  let guests: Guest[] = [];
  let settings: WeddingSettings = { ...DEFAULT_SETTINGS };
  try {
    [guests, settings] = await Promise.all([listGuests(), getSettings()]);
  } catch (error) {
    console.warn(
      'Blob store unavailable or suspended on /admin, using local fallback:',
      error
    );
  }

  return (
    <AdminClient
      initialAuthenticated={true}
      initialGuests={guests}
      initialSettings={settings}
      initialStorageInfo={getStorageInfo()}
    />
  );
}
