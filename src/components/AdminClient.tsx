'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { upload as vercelBlobUpload } from '@vercel/blob/client';
import * as XLSX from 'xlsx';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LogOut,
  Music,
  Palette,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users
} from 'lucide-react';
import {
  ARABIC_FONTS,
  BODY_FONTS,
  ENGLISH_FONTS,
  resolveArabicFont,
  resolveBodyFont,
  resolveEnglishFont
} from '@/lib/fonts';
import {
  DEFAULT_SETTINGS,
  Guest,
  RsvpStatus,
  StorageInfo,
  WeddingSettings
} from '@/lib/types';

interface AdminClientProps {
  initialAuthenticated: boolean;
  initialGuests?: Guest[];
  initialSettings?: WeddingSettings;
  initialStorageInfo?: StorageInfo;
}

type AdminTab = 'guests' | 'media' | 'design' | 'content';

type MediaSlot =
  | 'bgCurtain'
  | 'bgHero'
  | 'bgWelcome'
  | 'bgLocation'
  | 'bgGift'
  | 'bgVenue'
  | 'ogImage'
  | 'musicUrl';

const ACCENT_SWATCHES = [
  { label: 'Olive Sage', hex: '#768968' },
  { label: 'Pure White', hex: '#ffffff' },
  { label: 'Champagne Gold', hex: '#c5a059' },
  { label: 'Rose Gold', hex: '#b76e79' },
  { label: 'Warm Sand', hex: '#e6d3b3' }
];

const BG_SWATCHES = [
  { label: 'Warm Ivory', hex: '#faf7f2' },
  { label: 'Espresso Dark', hex: '#161412' },
  { label: 'Charcoal Velvet', hex: '#221f1c' }
];

function generateRandomCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default function AdminClient({
  initialAuthenticated,
  initialGuests = [],
  initialSettings = DEFAULT_SETTINGS,
  initialStorageInfo
}: AdminClientProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('media');
  const [guests, setGuests] = useState<Guest[]>(initialGuests);
  const [settings, setSettings] = useState<WeddingSettings>(initialSettings);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | undefined>(
    initialStorageInfo
  );

  // CMS upload & save states
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [cmsNotice, setCmsNotice] = useState<string>('');
  const [cmsError, setCmsError] = useState<string>('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [importingDb, setImportingDb] = useState(false);
  const [recoveringBlob, setRecoveringBlob] = useState(false);

  // Add/Edit Guest form state
  const [gCode, setGCode] = useState('');
  const [gNameEN, setGNameEN] = useState('');
  const [gNameAR, setGNameAR] = useState('');
  const [gSeats, setGSeats] = useState<number>(5);
  const [editingExisting, setEditingExisting] = useState(false);
  const [savingGuest, setSavingGuest] = useState(false);

  // Table filter & copy feedback
  const [filterStatus, setFilterStatus] = useState<'ALL' | RsvpStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const updateField = <K extends keyof WeddingSettings>(
    key: K,
    val: WeddingSettings[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);

    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAuthenticated(true);
        setGuests(data.guests || []);
        setSettings(data.settings || DEFAULT_SETTINGS);
        setStorageInfo(data.storageInfo);
      } else {
        setLoginError(data.error || 'Invalid username or password.');
      }
    } catch {
      setLoginError('Failed to connect to server.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/session', { method: 'DELETE' });
    setAuthenticated(false);
    setUsername('');
    setPassword('');
  };

  const refreshDashboard = async () => {
    const res = await fetch('/api/admin/session');
    if (res.ok) {
      const data = await res.json();
      if (data.ok) {
        setGuests(data.guests || []);
        setSettings(data.settings || DEFAULT_SETTINGS);
        setStorageInfo(data.storageInfo);
      }
    }
  };

  // Statistics computation
  const stats = useMemo(() => {
    let confirmedFamilies = 0;
    let confirmedSeats = 0;
    let declinedFamilies = 0;
    let pendingFamilies = 0;

    for (const g of guests) {
      if (g.status === 'Confirmed') {
        confirmedFamilies++;
        confirmedSeats += g.attendingSeats;
      } else if (g.status === 'Declined') {
        declinedFamilies++;
      } else {
        pendingFamilies++;
      }
    }

    return {
      totalEntries: guests.length,
      confirmedFamilies,
      confirmedSeats,
      declinedFamilies,
      pendingFamilies
    };
  }, [guests]);

  const filteredGuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return guests.filter((g) => {
      if (filterStatus !== 'ALL' && g.status !== filterStatus) return false;
      if (!q) return true;
      return (
        g.code.toLowerCase().includes(q) ||
        g.nameEN.toLowerCase().includes(q) ||
        g.nameAR.toLowerCase().includes(q)
      );
    });
  }, [guests, filterStatus, searchQuery]);

  // Upload media file (Vercel Blob client upload in prod, multipart locally)
  const handleFileUpload = async (slot: MediaSlot, file: File | undefined) => {
    if (!file) return;
    setUploadingSlot(slot);
    setCmsError('');
    setCmsNotice('');

    try {
      let uploadedUrl = '';

      if (storageInfo?.media === 'vercel-blob') {
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-');
        const blob = await vercelBlobUpload(
          `wedding/${Date.now()}-${cleanName}`,
          file,
          {
            access: 'public',
            handleUploadUrl: '/api/admin/blob-upload'
          }
        );
        uploadedUrl = blob.url;

        const saveRes = await fetch('/api/admin/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ settings: { [slot]: uploadedUrl } })
        });
        const saveData = await saveRes.json();
        if (!saveRes.ok || !saveData.ok) {
          throw new Error(saveData.error || 'Failed to save uploaded media URL');
        }
        setSettings(saveData.settings);
      } else {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('slot', slot);
        formData.append('autoSave', 'true');

        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Upload failed');
        }
        uploadedUrl = data.url;
        if (data.settings) {
          setSettings(data.settings);
        } else {
          setSettings((prev) => ({ ...prev, [slot]: uploadedUrl }));
        }
      }

      setCmsNotice(`Uploaded & activated ${file.name} ✓`);
      setTimeout(() => setCmsNotice(''), 4000);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setCmsError('');
    setCmsNotice('');

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSettings(data.settings);
        setCmsNotice('All CMS changes saved & live ✓');
        setTimeout(() => setCmsNotice(''), 3500);
      } else {
        setCmsError(data.error || 'Failed to save settings');
      }
    } catch {
      setCmsError('Network error while saving settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetSlot = async (slot: MediaSlot) => {
    const defaultVal = DEFAULT_SETTINGS[slot];
    setSettings((prev) => ({ ...prev, [slot]: defaultVal }));
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { [slot]: defaultVal } })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setSettings(data.settings);
      setCmsNotice('Reset to default ✓');
      setTimeout(() => setCmsNotice(''), 3000);
    }
  };

  const handleSaveGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gCode.trim() || !gNameEN.trim() || !gNameAR.trim()) return;
    setSavingGuest(true);

    try {
      const res = await fetch('/api/admin/guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guest: {
            code: gCode.trim(),
            nameEN: gNameEN.trim(),
            nameAR: gNameAR.trim(),
            maxSeats: Number(gSeats) || 5
          }
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setGCode('');
        setGNameEN('');
        setGNameAR('');
        setGSeats(5);
        setEditingExisting(false);
        if (Array.isArray(data.guests)) {
          setGuests(data.guests);
        } else {
          await refreshDashboard();
        }
      }
    } finally {
      setSavingGuest(false);
    }
  };

  const handleEditRow = (g: Guest) => {
    setGCode(g.code);
    setGNameEN(g.nameEN);
    setGNameAR(g.nameAR);
    setGSeats(g.maxSeats);
    setEditingExisting(true);
    window.scrollTo({ top: 220, behavior: 'smooth' });
  };

  const handleDeleteRow = async (code: string) => {
    if (!window.confirm(`Delete RSVP / invitation "${code}"?`)) return;
    setGuests((prev) =>
      prev.filter((g) => g.code.toLowerCase() !== code.toLowerCase())
    );
    const res = await fetch(
      `/api/admin/guests?code=${encodeURIComponent(code)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.guests)) {
        setGuests(data.guests);
      }
    } else {
      await refreshDashboard();
    }
  };

  const getSiteOrigin = () =>
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://samer-and-rafca.vercel.app';

  const buildInviteUrl = (code?: string) => {
    const base = getSiteOrigin();
    return code ? `${base}/?g=${encodeURIComponent(code)}` : `${base}/`;
  };

  const buildWhatsAppShareUrl = (guest?: Guest) => {
    const inviteUrl = guest ? buildInviteUrl(guest.code) : buildInviteUrl();
    const cleanEN = settings.coupleNamesEN.replace(/\s*\n+\s*/g, ' ').trim();
    const cleanAR = settings.coupleNamesAR.replace(/\s*\n+\s*/g, ' ').trim();
    const message = guest
      ? [
          `💍 *${cleanEN} — Wedding Invitation*`,
          `Dear *${guest.nameEN}*,`,
          `We joyfully invite you to celebrate our wedding on *${settings.weddingDateEN}* at *${settings.venueNameEN}*.`,
          ``,
          `✨ *دعوة زفاف ${cleanAR}*`,
          `عزيزنا *${guest.nameAR}*،`,
          `يسرّنا دعوتكم لمشاركتنا فرحة زفافنا يوم *${settings.weddingDateAR}* في *${settings.venueNameAR}*.`,
          ``,
          `🔗 Open your invitation & confirm before *${settings.rsvpDeadlineEN}* / لمشاهدة الدعوة وتأكيد الحضور:`,
          inviteUrl
        ].join('\n')
      : [
          `💍 *${cleanEN} — Wedding Invitation*`,
          `We joyfully invite you to celebrate our wedding on *${settings.weddingDateEN}* at *${settings.venueNameEN}*.`,
          ``,
          `✨ *دعوة زفاف ${cleanAR}*`,
          `يسرّنا دعوتكم لمشاركتنا فرحة زفافنا يوم *${settings.weddingDateAR}* في *${settings.venueNameAR}*.`,
          ``,
          `🔗 Open invitation & confirm attendance before *${settings.rsvpDeadlineEN}*:`,
          inviteUrl
        ].join('\n');

    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  };

  const handleCopyLink = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(key);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Ignore
    }
  };

  // Multi-sheet Excel (.xlsx) Export
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const confirmedList = guests.filter((g) => g.status === 'Confirmed');
    const declinedList = guests.filter((g) => g.status === 'Declined');
    const pendingList = guests.filter((g) => g.status === 'Pending');

    const totalConfirmedSeats = confirmedList.reduce(
      (s, g) => s + g.attendingSeats,
      0
    );

    const summaryRows = [
      [
        `${settings.coupleNamesEN.replace(/\s*\n+\s*/g, ' ').trim()} Wedding — RSVP Statistics`,
        ''
      ],
      ['Generated On', new Date().toLocaleString()],
      ['RSVP Edit Deadline', settings.rsvpDeadlineEN],
      ['Location', `${settings.venueNameEN} (${settings.locationMapUrl})`],
      ['', ''],
      ['Metric', 'Count'],
      ['Total Guest Entries', guests.length],
      ['Confirmed Parties', confirmedList.length],
      ['Total Confirmed Attending Guests', totalConfirmedSeats],
      ['Declined Parties', declinedList.length],
      ['Pending Invites', pendingList.length]
    ];
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet(summaryRows),
      'Summary Stats'
    );

    const formatGuest = (g: Guest) => ({
      Code: g.code,
      'Guest Name (EN)': g.nameEN,
      'Guest Name (AR)': g.nameAR,
      Status: g.status,
      'Total Attending': g.attendingSeats,
      'Plus Guests':
        g.status === 'Confirmed' && g.attendingSeats > 1
          ? `+${g.attendingSeats - 1}`
          : g.status === 'Confirmed'
            ? 'Just Me'
            : '-',
      Message: g.message,
      'Last Updated': g.updatedAt
    });

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(guests.map(formatGuest)),
      'All Guests'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(confirmedList.map(formatGuest)),
      'Confirmed'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(declinedList.concat(pendingList).map(formatGuest)),
      'Declined & Pending'
    );

    XLSX.writeFile(
      wb,
      `Samer_Rafca_Wedding_RSVPs_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const handleExportJsonBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      guests
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Samer_Rafca_DB_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackupFile = async (file: File | undefined) => {
    if (!file) return;
    setImportingDb(true);
    setCmsError('');
    setCmsNotice('');

    try {
      const lower = file.name.toLowerCase();
      let parsedGuests: Partial<Guest>[] = [];
      let parsedSettings: Partial<WeddingSettings> | undefined;

      if (lower.endsWith('.json')) {
        const raw = await file.text();
        const json = JSON.parse(raw);
        if (Array.isArray(json)) {
          parsedGuests = json;
        } else if (json && typeof json === 'object') {
          if (Array.isArray(json.guests)) parsedGuests = json.guests;
          if (json.settings && typeof json.settings === 'object') {
            parsedSettings = json.settings;
          }
        }
      } else {
        // Parse Excel (.xlsx / .xls) or .csv exported from /admin or custom guest sheet
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const targetSheets = wb.SheetNames.includes('All Guests')
          ? ['All Guests']
          : wb.SheetNames.filter((n) => !/summary/i.test(n));

        for (const sheetName of targetSheets) {
          const sheet = wb.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
          rows.forEach((r, idx) => {
            const nameEN = String(
              r['Guest Name (EN)'] ??
                r['Guest Name'] ??
                r['Name (English)'] ??
                r['Name'] ??
                r['nameEN'] ??
                ''
            ).trim();
            const nameAR = String(
              r['Guest Name (AR)'] ??
                r['Arabic Name'] ??
                r['الاسم'] ??
                r['nameAR'] ??
                nameEN
            ).trim();
            if (!nameEN && !nameAR) return;

            const code = String(
              r['Code'] ?? r['Guest Code'] ?? r['code'] ?? `imp-${idx + 1}`
            ).trim();
            const rawStatus = String(
              r['Status'] ?? r['Attendance'] ?? r['status'] ?? 'Pending'
            ).trim();
            const status: RsvpStatus =
              /confirm/i.test(rawStatus)
                ? 'Confirmed'
                : /declin/i.test(rawStatus)
                  ? 'Declined'
                  : 'Pending';
            const attending =
              Number(
                r['Total Attending'] ??
                  r['Party Size'] ??
                  r['Attending'] ??
                  r['attendingSeats'] ??
                  (status === 'Confirmed' ? 1 : 0)
              ) || 0;
            const maxSeats =
              Number(r['Max Seats'] ?? r['maxSeats'] ?? Math.max(5, attending)) ||
              5;
            const message = String(
              r['Message'] ?? r['Wishes'] ?? r['Notes'] ?? r['message'] ?? ''
            ).trim();
            const updatedAt = String(
              r['Last Updated'] ?? r['Timestamp'] ?? r['updatedAt'] ?? ''
            ).trim();

            parsedGuests.push({
              code,
              nameEN: nameEN || nameAR,
              nameAR: nameAR || nameEN,
              maxSeats,
              status,
              attendingSeats: status === 'Confirmed' ? Math.max(1, attending) : 0,
              message,
              updatedAt
            });
          });
        }
      }

      if (parsedGuests.length === 0 && !parsedSettings) {
        throw new Error(
          'No guest rows or settings found in file. Upload LATEST-WEDDING-DB.json (from export-blobs.mjs) or a previously exported Wedding RSVPs .xlsx file.'
        );
      }

      const res = await fetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guests: parsedGuests,
          settings: parsedSettings,
          mode: 'merge'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Import failed');
      }

      if (Array.isArray(data.guests)) setGuests(data.guests);
      if (data.settings) setSettings(data.settings);
      if (data.storageInfo) setStorageInfo(data.storageInfo);
      setActiveTab('guests');
      setCmsNotice(
        `Imported ${data.importedCount} guest entries${
          parsedSettings ? ' + CMS settings' : ''
        } ✓`
      );
      setTimeout(() => setCmsNotice(''), 5000);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to import file');
    } finally {
      setImportingDb(false);
    }
  };

  const handleRecoverFromBlob = async () => {
    setRecoveringBlob(true);
    setCmsError('');
    setCmsNotice('');
    try {
      const res = await fetch('/api/admin/recover-blob', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCmsError(data.error || 'Old Blob store is still suspended.');
        return;
      }
      if (Array.isArray(data.guests)) setGuests(data.guests);
      if (data.settings) setSettings(data.settings);
      if (data.storageInfo) setStorageInfo(data.storageInfo);
      setActiveTab('guests');
      setCmsNotice(
        `Recovered ${data.importedCount} guest entries from old Blob snapshot (${data.snapshotSavedAt}) ✓`
      );
      setTimeout(() => setCmsNotice(''), 6000);
    } catch {
      setCmsError('Network error while checking old Blob snapshot.');
    } finally {
      setRecoveringBlob(false);
    }
  };

  if (!authenticated) {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <form onSubmit={handleLogin} className="glass-light admin-card">
            <h2
              style={{
                fontFamily: 'var(--font-cormorant), Georgia, serif',
                fontSize: '2rem',
                textAlign: 'center'
              }}
            >
              Samer &amp; Rafca — CMS
            </h2>
            <p className="muted" style={{ textAlign: 'center' }}>
              Sign in to customize background images, music, fonts, colors,
              venue details, and manage WhatsApp RSVPs.
            </p>
            <div className="form-group">
              <label htmlFor="adminUser">Username</label>
              <input
                id="adminUser"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="adminPass">Password</label>
              <input
                id="adminPass"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {loginError && <p className="error-text">{loginError}</p>}
            <button
              type="submit"
              disabled={loggingIn}
              className="btn-primary full-width"
            >
              {loggingIn ? 'Signing In...' : 'Sign In'}
            </button>
            <p style={{ marginTop: '0.5rem', textAlign: 'center' }}>
              <Link href="/" className="muted" style={{ textDecoration: 'none' }}>
                ← Back to Invitation
              </Link>
            </p>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <div className="container admin-dashboard">
        {/* Header */}
        <div className="admin-header">
          <div>
            <h1>Wedding Invitation CMS &amp; RSVP Manager</h1>
            <p className="muted">
              Customize images, music, fonts, colors, venue &amp; track live
              confirmations
            </p>
            {storageInfo && (
              <div className="storage-pills">
                <span
                  className={`storage-pill ${
                    storageInfo.database === 'upstash-redis' ||
                    storageInfo.database === 'postgres' ||
                    storageInfo.database === 'google-sheets' ||
                    storageInfo.database === 'vercel-blob'
                      ? 'cloud'
                      : storageInfo.database === 'ephemeral-tmp'
                        ? 'warn'
                        : ''
                  }`}
                >
                  DB:{' '}
                  {storageInfo.database === 'upstash-redis'
                    ? 'Upstash Redis (NoSQL JSON) ✓'
                    : storageInfo.database === 'postgres'
                      ? 'Vercel Postgres / Neon ✓'
                      : storageInfo.database === 'google-sheets'
                        ? 'Google Sheets DB ✓'
                        : storageInfo.database === 'vercel-blob'
                          ? 'Vercel Cloud Store ✓'
                          : storageInfo.database === 'local-file'
                            ? 'Local File (Dev)'
                            : 'Temp Memory (Connect Upstash Redis, Sheets, or Postgres)'}
                </span>
                <span
                  className={`storage-pill ${
                    storageInfo.media === 'vercel-blob'
                      ? 'cloud'
                      : storageInfo.media === 'url-only'
                        ? 'warn'
                        : ''
                  }`}
                >
                  Media:{' '}
                  {storageInfo.media === 'vercel-blob'
                    ? 'Vercel Blob Uploads ✓'
                    : storageInfo.media === 'local-public'
                      ? 'Local Uploads (public/uploads)'
                      : 'URL Mode (Connect BLOB_READ_WRITE_TOKEN for file uploads)'}
                </span>
              </div>
            )}
          </div>

          <div className="admin-actions">
            <a
              href={buildWhatsAppShareUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline-dark"
              style={{ borderColor: '#25d366', color: '#15803d' }}
            >
              <Send size={15} /> Share General Link on WhatsApp
            </a>
            <Link href="/" target="_blank" className="btn-outline-dark">
              <ExternalLink size={15} /> View Live Page
            </Link>
            <button
              type="button"
              disabled={recoveringBlob}
              onClick={handleRecoverFromBlob}
              className="btn-outline-dark"
              title="Automatically pull your Dec 15 old DB snapshot directly from Vercel Blob into the new DB as soon as Blob unlocks/resets"
            >
              <RefreshCw
                size={15}
                className={recoveringBlob ? 'spin' : undefined}
              />{' '}
              {recoveringBlob ? 'Checking Old Blob...' : 'Sync Old Blob DB'}
            </button>
            <label
              className="btn-outline-dark"
              style={{ cursor: importingDb ? 'wait' : 'pointer' }}
              title="Import LATEST-WEDDING-DB.json (from export-blobs.mjs) or a previously exported Wedding RSVPs .xlsx file"
            >
              <Upload size={15} />
              {importingDb ? 'Importing...' : 'Import Old DB (.xlsx / .json)'}
              <input
                type="file"
                accept=".json,.xlsx,.xls,.csv"
                hidden
                disabled={importingDb}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  handleImportBackupFile(f);
                }}
              />
            </label>
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="btn-outline-dark"
              title="Download full JSON backup of all guests & CMS settings"
            >
              <Download size={15} /> Backup (.json)
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="btn-primary"
            >
              <Download size={16} /> Export Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-outline-dark"
            >
              <LogOut size={15} /> Logout
            </button>
          </div>
        </div>

        {/* Live Statistics Cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <span>Total Entries / Invites</span>
            <strong>{stats.totalEntries}</strong>
          </div>
          <div className="stat-card confirmed">
            <span>Confirmed Parties</span>
            <strong>{stats.confirmedFamilies}</strong>
          </div>
          <div className="stat-card confirmed">
            <span>Total Confirmed Guests</span>
            <strong>{stats.confirmedSeats}</strong>
          </div>
          <div className="stat-card declined">
            <span>Declined</span>
            <strong>{stats.declinedFamilies}</strong>
          </div>
          <div className="stat-card pending">
            <span>Pending</span>
            <strong>{stats.pendingFamilies}</strong>
          </div>
        </div>

        {/* CMS Navigation Tabs */}
        <div className="admin-tabs">
          <button
            type="button"
            className={`admin-tab ${activeTab === 'media' ? 'active' : ''}`}
            onClick={() => setActiveTab('media')}
          >
            <ImageIcon size={16} /> Images &amp; Music
          </button>
          <button
            type="button"
            className={`admin-tab ${activeTab === 'design' ? 'active' : ''}`}
            onClick={() => setActiveTab('design')}
          >
            <Palette size={16} /> Fonts &amp; Theme
          </button>
          <button
            type="button"
            className={`admin-tab ${activeTab === 'content' ? 'active' : ''}`}
            onClick={() => setActiveTab('content')}
          >
            <FileText size={16} /> Text, Location &amp; Whish
          </button>
          <button
            type="button"
            className={`admin-tab ${activeTab === 'guests' ? 'active' : ''}`}
            onClick={() => setActiveTab('guests')}
          >
            <Users size={16} /> RSVPs &amp; Guest List ({guests.length})
          </button>
        </div>

        {/* Global Save Status Bar */}
        {(cmsNotice || cmsError) && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.75rem 1.1rem',
              borderRadius: '12px',
              background: cmsError ? '#ffebe9' : '#dafbe1',
              color: cmsError ? '#cf222e' : '#1a7f37',
              fontWeight: 600
            }}
          >
            {cmsError || cmsNotice}
          </div>
        )}

        {/* ====================================================
            TAB 1: IMAGES & BACKGROUND MUSIC CMS
           ==================================================== */}
        {activeTab === 'media' && (
          <section className="admin-panel">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem'
              }}
            >
              <div>
                <h3>Background Images &amp; Wedding Audio</h3>
                <p className="muted">
                  Upload photos and MP3/WAV audio directly from your device
                  (activates immediately), or paste any external URL.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="btn-primary"
              >
                {savingSettings ? 'Saving...' : 'Save Media Settings'}
              </button>
            </div>

            <div className="media-grid">
              {/* Slot 1: Hero Background Image */}
              <div className="media-slot-card">
                <div className="media-slot-header">
                  <h4>1. Hero Background Image</h4>
                  <button
                    type="button"
                    onClick={() => handleResetSlot('bgHero')}
                    className="btn-ghost"
                  >
                    Reset
                  </button>
                </div>
                <div className="media-preview-box">
                  {settings.bgHero ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={settings.bgHero} alt="Hero background preview" />
                  ) : (
                    <span style={{ color: '#aaa', fontSize: '0.85rem' }}>
                      No image set
                    </span>
                  )}
                </div>
                <div className="upload-row">
                  <label className="btn-upload">
                    <Upload size={14} />
                    {uploadingSlot === 'bgHero'
                      ? 'Uploading...'
                      : 'Upload Hero Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('bgHero', e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <div className="form-group">
                  <label>Image URL / Path</label>
                  <input
                    type="text"
                    value={settings.bgHero}
                    onChange={(e) => updateField('bgHero', e.target.value)}
                    placeholder="/assets/bg-hero.jpg or https://..."
                  />
                </div>
              </div>

              {/* Slot 2: RSVP Background Image */}
              <div className="media-slot-card">
                <div className="media-slot-header">
                  <h4>2. RSVP Section Background</h4>
                  <button
                    type="button"
                    onClick={() => handleResetSlot('bgVenue')}
                    className="btn-ghost"
                  >
                    Reset
                  </button>
                </div>
                <div className="media-preview-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={settings.bgVenue || '/assets/bg-curtain.jpg'}
                    alt="RSVP background preview"
                  />
                </div>
                <div className="upload-row">
                  <label className="btn-upload">
                    <Upload size={14} />
                    {uploadingSlot === 'bgVenue'
                      ? 'Uploading...'
                      : 'Upload RSVP Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('bgVenue', e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <div className="form-group">
                  <label>Image URL / Path</label>
                  <input
                    type="text"
                    value={settings.bgVenue}
                    onChange={(e) => updateField('bgVenue', e.target.value)}
                    placeholder="/assets/bg-venue.jpg or https://..."
                  />
                </div>
              </div>

              {/* Slot 3: Slide 2 (Verse & Families) Background */}
              <div className="media-slot-card">
                <div className="media-slot-header">
                  <h4>3. Slide 2 (Verse &amp; Names) Photo</h4>
                  <button
                    type="button"
                    onClick={() => handleResetSlot('bgWelcome')}
                    className="btn-ghost"
                  >
                    Reset
                  </button>
                </div>
                <div className="media-preview-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={settings.bgWelcome || '/assets/bg-welcome.jpg'}
                    alt="Slide 2 preview"
                  />
                </div>
                <div className="upload-row">
                  <label className="btn-upload">
                    <Upload size={14} />
                    {uploadingSlot === 'bgWelcome'
                      ? 'Uploading...'
                      : 'Upload Slide 2 Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('bgWelcome', e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <div className="form-group">
                  <label>Image URL / Path</label>
                  <input
                    type="text"
                    value={settings.bgWelcome}
                    onChange={(e) => updateField('bgWelcome', e.target.value)}
                    placeholder="/assets/bg-venue.jpg or https://..."
                  />
                </div>
              </div>

              {/* Slot 4: Slide 3 (Location Frame) Background */}
              <div className="media-slot-card">
                <div className="media-slot-header">
                  <h4>4. Slide 3 (Location) Photo</h4>
                  <button
                    type="button"
                    onClick={() => handleResetSlot('bgLocation')}
                    className="btn-ghost"
                  >
                    Reset
                  </button>
                </div>
                <div className="media-preview-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={settings.bgLocation || '/assets/bg-location.jpg'}
                    alt="Slide 3 preview"
                  />
                </div>
                <div className="upload-row">
                  <label className="btn-upload">
                    <Upload size={14} />
                    {uploadingSlot === 'bgLocation'
                      ? 'Uploading...'
                      : 'Upload Slide 3 Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('bgLocation', e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <div className="form-group">
                  <label>Image URL / Path</label>
                  <input
                    type="text"
                    value={settings.bgLocation}
                    onChange={(e) => updateField('bgLocation', e.target.value)}
                    placeholder="/assets/bg-hero.jpg or https://..."
                  />
                </div>
              </div>

              {/* Slot 5: Slide 4 (Whish Registry) Background */}
              <div className="media-slot-card">
                <div className="media-slot-header">
                  <h4>5. Slide 4 (Thank You / Whish) Photo</h4>
                  <button
                    type="button"
                    onClick={() => handleResetSlot('bgGift')}
                    className="btn-ghost"
                  >
                    Reset
                  </button>
                </div>
                <div className="media-preview-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={settings.bgGift || '/assets/bg-hero.jpg'}
                    alt="Slide 4 preview"
                  />
                </div>
                <div className="upload-row">
                  <label className="btn-upload">
                    <Upload size={14} />
                    {uploadingSlot === 'bgGift'
                      ? 'Uploading...'
                      : 'Upload Slide 4 Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('bgGift', e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <div className="form-group">
                  <label>Image URL / Path</label>
                  <input
                    type="text"
                    value={settings.bgGift}
                    onChange={(e) => updateField('bgGift', e.target.value)}
                    placeholder="/assets/bg-venue.jpg or https://..."
                  />
                </div>
              </div>

              {/* Slot 6: Landing Curtain Background Image */}
              <div className="media-slot-card">
                <div className="media-slot-header">
                  <h4>6. Landing Screen Photo</h4>
                  <button
                    type="button"
                    onClick={() => handleResetSlot('bgCurtain')}
                    className="btn-ghost"
                  >
                    Reset
                  </button>
                </div>
                <div className="media-preview-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={settings.bgCurtain || '/assets/bg-curtain.jpg'}
                    alt="Curtain background"
                  />
                </div>
                <div className="upload-row">
                  <label className="btn-upload">
                    <Upload size={14} />
                    {uploadingSlot === 'bgCurtain'
                      ? 'Uploading...'
                      : 'Upload Landing Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('bgCurtain', e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <div className="form-group">
                  <label>Landing Photo URL</label>
                  <input
                    type="text"
                    value={settings.bgCurtain}
                    onChange={(e) => updateField('bgCurtain', e.target.value)}
                    placeholder="/assets/bg-hero.jpg or https://..."
                  />
                </div>
              </div>

              {/* Slot 4: WhatsApp Link Preview Image */}
              <div className="media-slot-card">
                <div className="media-slot-header">
                  <h4>4. WhatsApp Preview Card</h4>
                  <button
                    type="button"
                    onClick={() => handleResetSlot('ogImage')}
                    className="btn-ghost"
                  >
                    Auto-Card
                  </button>
                </div>
                <div className="media-preview-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={settings.ogImage || '/api/og'}
                    alt="WhatsApp preview card"
                  />
                </div>
                <div className="upload-row">
                  <label className="btn-upload">
                    <Upload size={14} />
                    {uploadingSlot === 'ogImage'
                      ? 'Uploading...'
                      : 'Upload OG Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('ogImage', e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <div className="form-group">
                  <label>Custom OG Image URL (blank = dynamic card)</label>
                  <input
                    type="text"
                    value={settings.ogImage}
                    onChange={(e) => updateField('ogImage', e.target.value)}
                    placeholder="Leave blank for automatic S&R crest card"
                  />
                </div>
              </div>

              {/* Slot 5: Background Wedding Audio */}
              <div className="media-slot-card" style={{ gridColumn: '1 / -1' }}>
                <div className="media-slot-header">
                  <h4>
                    <Music
                      size={16}
                      style={{ verticalAlign: 'middle', marginRight: '0.4rem' }}
                    />
                    5. Background Wedding Music
                  </h4>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <select
                      value={settings.musicEnabled}
                      onChange={(e) =>
                        updateField('musicEnabled', e.target.value)
                      }
                      style={{ padding: '0.4rem 0.75rem', fontSize: '0.84rem' }}
                    >
                      <option value="true">Music Enabled</option>
                      <option value="false">Music Disabled</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleResetSlot('musicUrl')}
                      className="btn-ghost"
                    >
                      Reset Default Audio
                    </button>
                  </div>
                </div>

                <div className="audio-preview-box">
                  <span className="muted" style={{ fontSize: '0.82rem' }}>
                    Current Track Preview (starts automatically when guest selects
                    English or Arabic on landing screen):
                  </span>
                  {settings.musicUrl ? (
                    <audio
                      key={settings.musicUrl}
                      controls
                      src={settings.musicUrl}
                    />
                  ) : (
                    <span className="muted">No audio URL configured</span>
                  )}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'auto 1fr',
                    gap: '0.85rem',
                    alignItems: 'center'
                  }}
                >
                  <label className="btn-upload" style={{ height: '44px' }}>
                    <Upload size={14} />
                    {uploadingSlot === 'musicUrl'
                      ? 'Uploading Audio...'
                      : 'Upload Song (MP3 / WAV / M4A)'}
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
                      hidden
                      disabled={uploadingSlot !== null}
                      onChange={(e) =>
                        handleFileUpload('musicUrl', e.target.files?.[0])
                      }
                    />
                  </label>
                  <input
                    type="text"
                    value={settings.musicUrl}
                    onChange={(e) => updateField('musicUrl', e.target.value)}
                    placeholder="/assets/wedding_invite_loop.mp3 or https://..."
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ====================================================
            TAB 2: FONTS, BRIDE & GROOM STUDIO & FONT SHOWCASE
           ==================================================== */}
        {activeTab === 'design' && (
          <>
            {/* PANEL A: BRIDE & GROOM NAMES — FONTS, SPACING & ALIGNMENT */}
            <section className="admin-panel">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}
              >
                <div>
                  <h3>Bride &amp; Groom Names — Fonts, Spacing &amp; Alignment</h3>
                  <p className="muted">
                    Customize English &amp; Arabic fonts, size, word/letter
                    spacing, line height, margins, and alignment for the couple
                    names (use Enter for multi-line layout).
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        namesFontEN: DEFAULT_SETTINGS.namesFontEN,
                        namesFontAR: DEFAULT_SETTINGS.namesFontAR,
                        namesScaleEN: DEFAULT_SETTINGS.namesScaleEN,
                        namesScaleAR: DEFAULT_SETTINGS.namesScaleAR,
                        namesLetterSpacingEN: DEFAULT_SETTINGS.namesLetterSpacingEN,
                        namesWordSpacing: DEFAULT_SETTINGS.namesWordSpacing,
                        namesLineHeight: DEFAULT_SETTINGS.namesLineHeight,
                        namesMarginY: DEFAULT_SETTINGS.namesMarginY,
                        namesAlign: DEFAULT_SETTINGS.namesAlign,
                        namesAlignEN: DEFAULT_SETTINGS.namesAlignEN,
                        namesAlignAR: DEFAULT_SETTINGS.namesAlignAR,
                        namesWeight: DEFAULT_SETTINGS.namesWeight,
                        namesColor: DEFAULT_SETTINGS.namesColor
                      }))
                    }
                  >
                    Reset Name Style
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={savingSettings}
                    className="btn-primary"
                  >
                    {savingSettings ? 'Saving...' : 'Save Fonts & Name Style'}
                  </button>
                </div>
              </div>

              {/* Couple Names Text (supports multi-line & extra spaces) */}
              <div className="settings-grid" style={{ marginTop: '1.1rem' }}>
                <div className="form-group">
                  <label>Bride &amp; Groom Names (English — multi-line supported)</label>
                  <textarea
                    rows={2}
                    value={settings.coupleNamesEN}
                    onChange={(e) => updateField('coupleNamesEN', e.target.value)}
                    placeholder="Samer & Rafca"
                  />
                </div>
                <div className="form-group">
                  <label>أسماء العروسين (Arabic — يدعم عدة أسطر)</label>
                  <textarea
                    rows={2}
                    dir="rtl"
                    value={settings.coupleNamesAR}
                    onChange={(e) => updateField('coupleNamesAR', e.target.value)}
                    placeholder="سامر ماتيا ورفقا شلش"
                  />
                </div>
              </div>

              {/* Dedicated Font Dropdowns + Alignment + Weight + Color */}
              <div className="settings-grid">
                <div className="form-group">
                  <label>English Names Font (Dropdown)</label>
                  <select
                    value={settings.namesFontEN || 'sacramento'}
                    onChange={(e) => updateField('namesFontEN', e.target.value)}
                  >
                    {ENGLISH_FONTS.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        style={{ fontFamily: f.family }}
                      >
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Arabic Names Font — خط أسماء العروسين (Dropdown)</label>
                  <select
                    value={settings.namesFontAR || 'arefruqaa'}
                    onChange={(e) => updateField('namesFontAR', e.target.value)}
                  >
                    {ARABIC_FONTS.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        style={{ fontFamily: f.family }}
                      >
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>English Couple Names Alignment &amp; Justify</label>
                  <div className="align-toggle-group">
                    {(['left', 'center', 'right', 'justify'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        className={`align-toggle-btn ${
                          (settings.namesAlignEN || settings.namesAlign || 'center') === al
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => updateField('namesAlignEN', al)}
                      >
                        {al === 'left'
                          ? 'Left'
                          : al === 'center'
                            ? 'Center'
                            : al === 'right'
                              ? 'Right'
                              : 'Justify'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label>Arabic Couple Names Alignment &amp; Justify (محاذاة الأسماء)</label>
                  <div className="align-toggle-group">
                    {(['right', 'center', 'left', 'justify'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        className={`align-toggle-btn ${
                          (settings.namesAlignAR || settings.namesAlign || 'center') === al
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => updateField('namesAlignAR', al)}
                      >
                        {al === 'right'
                          ? 'Right'
                          : al === 'center'
                            ? 'Center'
                            : al === 'left'
                              ? 'Left'
                              : 'Justify'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label>Names Font Weight</label>
                  <select
                    value={settings.namesWeight || '400'}
                    onChange={(e) => updateField('namesWeight', e.target.value)}
                  >
                    <option value="400">Regular (400)</option>
                    <option value="600">Semi-Bold (600)</option>
                    <option value="700">Bold (700)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Names Text Color</label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      type="color"
                      value={settings.namesColor || '#ffffff'}
                      onChange={(e) => updateField('namesColor', e.target.value)}
                      style={{ width: '54px', height: '42px', padding: '4px' }}
                    />
                    <input
                      type="text"
                      value={settings.namesColor || '#ffffff'}
                      onChange={(e) => updateField('namesColor', e.target.value)}
                      style={{ width: '120px' }}
                    />
                  </div>
                </div>
              </div>

              {/* Fine-Grained Size & Spacing Sliders */}
              <div className="settings-grid">
                <div className="form-group">
                  <label>
                    English Name Size (
                    {Math.round(Number(settings.namesScaleEN || 1) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min="0.65"
                    max="1.60"
                    step="0.05"
                    value={settings.namesScaleEN || '1'}
                    onChange={(e) => updateField('namesScaleEN', e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>
                    Arabic Name Size (
                    {Math.round(Number(settings.namesScaleAR || 1) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min="0.65"
                    max="1.60"
                    step="0.05"
                    value={settings.namesScaleAR || '1'}
                    onChange={(e) => updateField('namesScaleAR', e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>
                    Word Spacing ({Number(settings.namesWordSpacing || 0).toFixed(2)}em)
                  </label>
                  <input
                    type="range"
                    min="-0.08"
                    max="0.60"
                    step="0.02"
                    value={settings.namesWordSpacing || '0'}
                    onChange={(e) =>
                      updateField('namesWordSpacing', e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>
                    English Letter Spacing (
                    {Number(settings.namesLetterSpacingEN || 0).toFixed(2)}em)
                  </label>
                  <input
                    type="range"
                    min="-0.04"
                    max="0.30"
                    step="0.01"
                    value={settings.namesLetterSpacingEN || '0'}
                    onChange={(e) =>
                      updateField('namesLetterSpacingEN', e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>
                    Line Height ({Number(settings.namesLineHeight || 1.18).toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min="0.85"
                    max="2.10"
                    step="0.05"
                    value={settings.namesLineHeight || '1.18'}
                    onChange={(e) =>
                      updateField('namesLineHeight', e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>
                    Top / Bottom Margin ({Number(settings.namesMarginY || 0.2).toFixed(1)}rem)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="2.5"
                    step="0.1"
                    value={settings.namesMarginY || '0.2'}
                    onChange={(e) => updateField('namesMarginY', e.target.value)}
                  />
                </div>
              </div>

              {/* Real-Time Couple Names & Page Typography Preview Over Photo */}
              <div
                className="cms-live-preview"
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  backgroundImage: `linear-gradient(rgba(16,14,12,${
                    settings.overlayOpacity || 0.35
                  }), rgba(16,14,12,${
                    Number(settings.overlayOpacity || 0.35) + 0.15
                  })), url('${settings.bgHero || '/assets/bg-hero.jpg'}')`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  padding: '2.6rem 2rem'
                }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    border: '1px solid rgba(255,255,255,0.45)',
                    background: 'rgba(18,15,12,0.45)',
                    color: '#fff',
                    padding: '0.24rem 0.95rem',
                    borderRadius: '99px',
                    fontSize: '0.72rem',
                    letterSpacing: '0.14em',
                    marginBottom: '1rem'
                  }}
                >
                  LIVE BRIDE &amp; GROOM NAMES + PAGE PREVIEW
                </span>

                <div
                  style={{
                    width: '100%',
                    fontFamily: resolveEnglishFont(
                      settings.namesFontEN || 'sacramento',
                      'sacramento'
                    ),
                    fontSize: `calc(2.8rem * ${settings.namesScaleEN || 1})`,
                    fontWeight: Number(settings.namesWeight || 400),
                    letterSpacing: `${settings.namesLetterSpacingEN || 0}em`,
                    wordSpacing: `${settings.namesWordSpacing || 0}em`,
                    lineHeight: Number(settings.namesLineHeight || 1.18),
                    textAlign: (settings.namesAlignEN ||
                      settings.namesAlign ||
                      'center') as 'left' | 'center' | 'right' | 'justify',
                    textAlignLast:
                      (settings.namesAlignEN || settings.namesAlign || 'center') ===
                      'justify'
                        ? 'justify'
                        : 'auto',
                    marginTop: `${settings.namesMarginY || 0.2}rem`,
                    marginBottom: `${settings.namesMarginY || 0.2}rem`,
                    color: settings.namesColor || '#ffffff',
                    whiteSpace: 'pre-line',
                    textShadow: '0 3px 16px rgba(0,0,0,0.65)'
                  }}
                >
                  {settings.coupleNamesEN}
                </div>

                <div
                  dir="rtl"
                  style={{
                    width: '100%',
                    fontFamily: resolveArabicFont(
                      settings.namesFontAR || 'arefruqaa',
                      'arefruqaa'
                    ),
                    fontSize: `calc(2.1rem * ${settings.namesScaleAR || 1})`,
                    fontWeight: Number(settings.namesWeight || 400),
                    wordSpacing: `${settings.namesWordSpacing || 0}em`,
                    lineHeight: Number(settings.namesLineHeight || 1.3),
                    textAlign: (settings.namesAlignAR ||
                      settings.namesAlign ||
                      'center') as 'left' | 'center' | 'right' | 'justify',
                    textAlignLast:
                      (settings.namesAlignAR || settings.namesAlign || 'center') ===
                      'justify'
                        ? 'justify'
                        : 'auto',
                    marginTop: `${settings.namesMarginY || 0.2}rem`,
                    marginBottom: `${settings.namesMarginY || 0.2}rem`,
                    color: settings.namesColor || '#ffffff',
                    whiteSpace: 'pre-line',
                    textShadow: '0 3px 16px rgba(0,0,0,0.65)'
                  }}
                >
                  {settings.coupleNamesAR}
                </div>

                <p
                  style={{
                    marginTop: '1rem',
                    fontFamily: resolveEnglishFont(settings.fontEN, 'cormorant'),
                    color: 'rgba(255,255,255,0.92)',
                    fontSize: '1.05rem',
                    textShadow: '0 2px 10px rgba(0,0,0,0.6)'
                  }}
                >
                  {settings.heroLeadEN}
                </p>
                <p
                  dir="rtl"
                  style={{
                    marginTop: '0.35rem',
                    fontFamily: resolveArabicFont(settings.fontAR, 'amiri'),
                    color: 'rgba(255,255,255,0.92)',
                    fontSize: '1.12rem',
                    textShadow: '0 2px 10px rgba(0,0,0,0.6)'
                  }}
                >
                  {settings.heroLeadAR}
                </p>
                <p
                  style={{
                    marginTop: '0.6rem',
                    fontFamily: resolveBodyFont(settings.fontBody),
                    color: 'rgba(255,255,255,0.85)',
                    fontSize: '0.88rem',
                    letterSpacing: '0.14em'
                  }}
                >
                  {settings.venueNameEN} • {settings.weddingDateEN}
                </p>
              </div>
            </section>

            {/* PANEL B: GENERAL PAGE FONTS DROPDOWNS & THEME COLORS */}
            <section className="admin-panel">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}
              >
                <div>
                  <h3>Page Fonts Dropdowns &amp; Theme Colors</h3>
                  <p className="muted">
                    Select general section heading fonts, Arabic body font,
                    overlay darkness, and accent palette.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={savingSettings}
                  className="btn-primary"
                >
                  {savingSettings ? 'Saving...' : 'Save Theme & Fonts'}
                </button>
              </div>

              <div className="settings-grid" style={{ marginTop: '1.15rem' }}>
                <div className="form-group">
                  <label>English Section Headings Font (Dropdown)</label>
                  <select
                    value={settings.fontEN}
                    onChange={(e) => updateField('fontEN', e.target.value)}
                  >
                    {ENGLISH_FONTS.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        style={{ fontFamily: f.family }}
                      >
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Arabic Page Text Font — الخط العربي العام (Dropdown)</label>
                  <select
                    value={settings.fontAR}
                    onChange={(e) => updateField('fontAR', e.target.value)}
                  >
                    {ARABIC_FONTS.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        style={{ fontFamily: f.family }}
                      >
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Body / Subtitle Font (Dropdown)</label>
                  <select
                    value={settings.fontBody}
                    onChange={(e) => updateField('fontBody', e.target.value)}
                  >
                    {BODY_FONTS.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        style={{ fontFamily: f.family }}
                      >
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>
                    Photo Overlay Darkness (
                    {Math.round(Number(settings.overlayOpacity || 0.35) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min="0.20"
                    max="0.80"
                    step="0.05"
                    value={settings.overlayOpacity || '0.35'}
                    onChange={(e) =>
                      updateField('overlayOpacity', e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Primary Accent Color</label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      type="color"
                      value={settings.accentColor || '#768968'}
                      onChange={(e) => updateField('accentColor', e.target.value)}
                      style={{ width: '54px', height: '42px', padding: '4px' }}
                    />
                    <input
                      type="text"
                      value={settings.accentColor}
                      onChange={(e) => updateField('accentColor', e.target.value)}
                      style={{ width: '120px' }}
                    />
                  </div>
                  <div className="swatch-row">
                    {ACCENT_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        title={s.label}
                        onClick={() => updateField('accentColor', s.hex)}
                        className={`color-swatch ${
                          settings.accentColor.toLowerCase() === s.hex
                            ? 'selected'
                            : ''
                        }`}
                        style={{ background: s.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label>Page Background Color</label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      type="color"
                      value={settings.bgCreamColor || '#faf7f2'}
                      onChange={(e) => updateField('bgCreamColor', e.target.value)}
                      style={{ width: '54px', height: '42px', padding: '4px' }}
                    />
                    <input
                      type="text"
                      value={settings.bgCreamColor}
                      onChange={(e) => updateField('bgCreamColor', e.target.value)}
                      style={{ width: '120px' }}
                    />
                  </div>
                  <div className="swatch-row">
                    {BG_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        title={s.label}
                        onClick={() => updateField('bgCreamColor', s.hex)}
                        className={`color-swatch ${
                          settings.bgCreamColor.toLowerCase() === s.hex
                            ? 'selected'
                            : ''
                        }`}
                        style={{ background: s.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* PANEL C: VISUAL DISPLAY OF ALL ARABIC & ENGLISH GOOGLE FONTS */}
            <section className="admin-panel">
              <h3>Arabic Google Fonts Showcase ({ARABIC_FONTS.length} Fonts)</h3>
              <p className="muted">
                Visual display of every available Arabic Google Font rendering
                your actual names. Click a button on any card to apply it, then
                click <strong>Save Theme &amp; Fonts</strong>.
              </p>

              <div className="font-specimen-grid">
                {ARABIC_FONTS.map((f) => {
                  const isNames = (settings.namesFontAR || 'arefruqaa') === f.id;
                  const isPage = settings.fontAR === f.id;
                  return (
                    <div
                      key={f.id}
                      className={`font-specimen-card ${
                        isNames || isPage ? 'selected' : ''
                      }`}
                    >
                      <div className="font-specimen-meta">
                        <span>{f.label}</span>
                        <span>{f.category}</span>
                      </div>

                      <div
                        dir="rtl"
                        className="font-specimen-sample"
                        style={{ fontFamily: f.family }}
                      >
                        {settings.coupleNamesAR || 'سامر ماتيا ورفقا شلش'}
                      </div>

                      <p
                        dir="rtl"
                        style={{
                          fontFamily: f.family,
                          fontSize: '0.98rem',
                          color: '#5a5246'
                        }}
                      >
                        يسرّنا دعوتكم لمشاركتنا فرحة إكليلنا المقدّس
                      </p>

                      <div className="font-specimen-actions">
                        <button
                          type="button"
                          onClick={() => updateField('namesFontAR', f.id)}
                          className={`btn-sm ${
                            isNames ? 'btn-whatsapp' : 'btn-link'
                          }`}
                        >
                          {isNames ? '✓ Active for Names' : 'Use for Names'}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateField('fontAR', f.id)}
                          className={`btn-sm ${
                            isPage ? 'btn-whatsapp' : 'btn-link'
                          }`}
                        >
                          {isPage ? '✓ Active for Page' : 'Use for Page'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <hr
                style={{
                  border: 'none',
                  borderTop: '1px solid #eee7da',
                  margin: '2rem 0 1.5rem'
                }}
              />

              <h3>English Google Fonts Showcase ({ENGLISH_FONTS.length} Fonts)</h3>
              <p className="muted">
                Visual display of every English script &amp; serif Google Font
                rendering your names.
              </p>

              <div className="font-specimen-grid">
                {ENGLISH_FONTS.map((f) => {
                  const isNames =
                    (settings.namesFontEN || 'sacramento') === f.id;
                  const isHeading = settings.fontEN === f.id;
                  return (
                    <div
                      key={f.id}
                      className={`font-specimen-card ${
                        isNames || isHeading ? 'selected' : ''
                      }`}
                    >
                      <div className="font-specimen-meta">
                        <span>{f.label}</span>
                        <span>{f.category}</span>
                      </div>

                      <div
                        className="font-specimen-sample"
                        style={{ fontFamily: f.family }}
                      >
                        {settings.coupleNamesEN || 'Samer & Rafca'}
                      </div>

                      <p
                        style={{
                          fontFamily: f.family,
                          fontSize: '0.95rem',
                          color: '#5a5246'
                        }}
                      >
                        Together with their families • January 3, 2027
                      </p>

                      <div className="font-specimen-actions">
                        <button
                          type="button"
                          onClick={() => updateField('namesFontEN', f.id)}
                          className={`btn-sm ${
                            isNames ? 'btn-whatsapp' : 'btn-link'
                          }`}
                        >
                          {isNames ? '✓ Active for Names' : 'Use for Names'}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateField('fontEN', f.id)}
                          className={`btn-sm ${
                            isHeading ? 'btn-whatsapp' : 'btn-link'
                          }`}
                        >
                          {isHeading
                            ? '✓ Active for Headings'
                            : 'Use for Headings'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginTop: '1.5rem', textAlign: 'right' }}>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={savingSettings}
                  className="btn-primary"
                >
                  {savingSettings ? 'Saving...' : 'Save Theme & Fonts'}
                </button>
              </div>
            </section>
          </>
        )}

        {/* ====================================================
            TAB 3: TEXT COPY, UNIFIED VENUE & WHISH MONEY CMS
           ==================================================== */}
        {activeTab === 'content' && (
          <section className="admin-panel">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
                marginBottom: '1rem'
              }}
            >
              <div>
                <h3>Invitation Copy, Unified Location &amp; Whish Registry</h3>
                <p className="muted">
                  Edit every heading, date, unified ceremony/reception schedule,
                  Google Maps coordinates, and Whish details.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="btn-primary"
              >
                {savingSettings ? 'Saving...' : 'Save All Content'}
              </button>
            </div>

            {/* 1. Couple, Dates & RSVP Options */}
            <h4 style={{ color: 'var(--gold-dark)', marginTop: '0.5rem' }}>
              1. Couple Names (Multi-Line, Alignment, Justify &amp; Fonts), Dates &amp; Attendance Limit
            </h4>

            {/* Dedicated Couple Names Multi-Line + Align/Justify + Font Dropdown Studio */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '1.1rem',
                padding: '1.15rem',
                borderRadius: '14px',
                border: '1px solid #e4dccb',
                background: '#fcfaf6',
                marginTop: '0.75rem',
                marginBottom: '1.25rem'
              }}
            >
              {/* English Couple Names */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label>
                    Couple Names (EN) — Press Enter for New Line
                  </label>
                  <textarea
                    rows={3}
                    value={settings.coupleNamesEN}
                    onChange={(e) => updateField('coupleNamesEN', e.target.value)}
                    placeholder={'Samer Mathia\n&\nRafca Chalach'}
                  />
                </div>

                <div className="form-group">
                  <label>Align &amp; Justify (Couple Names EN Only)</label>
                  <div className="align-toggle-group">
                    {(['left', 'center', 'right', 'justify'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        className={`align-toggle-btn ${
                          (settings.namesAlignEN || settings.namesAlign || 'center') === al
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => updateField('namesAlignEN', al)}
                      >
                        {al === 'left'
                          ? 'Left'
                          : al === 'center'
                            ? 'Center'
                            : al === 'right'
                              ? 'Right'
                              : 'Justify'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label>English Couple Names Font ({ENGLISH_FONTS.length} Fonts)</label>
                  <select
                    value={settings.namesFontEN || 'sacramento'}
                    onChange={(e) => updateField('namesFontEN', e.target.value)}
                  >
                    {ENGLISH_FONTS.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        style={{ fontFamily: f.family }}
                      >
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Arabic Couple Names */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label>
                    أسماء العروسين (AR) — اضغط Enter لسطر جديد
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={settings.coupleNamesAR}
                    onChange={(e) => updateField('coupleNamesAR', e.target.value)}
                    placeholder={'سامر ماتيا\nو\nرفقا شلش'}
                  />
                </div>

                <div className="form-group">
                  <label>Align &amp; Justify — محاذاة الأسماء (AR Only)</label>
                  <div className="align-toggle-group">
                    {(['right', 'center', 'left', 'justify'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        className={`align-toggle-btn ${
                          (settings.namesAlignAR || settings.namesAlign || 'center') === al
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => updateField('namesAlignAR', al)}
                      >
                        {al === 'right'
                          ? 'Right'
                          : al === 'center'
                            ? 'Center'
                            : al === 'left'
                              ? 'Left'
                              : 'Justify'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label>Arabic Couple Names Font — الخط العربي ({ARABIC_FONTS.length} Fonts)</label>
                  <select
                    value={settings.namesFontAR || 'arefruqaa'}
                    onChange={(e) => updateField('namesFontAR', e.target.value)}
                  >
                    {ARABIC_FONTS.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        style={{ fontFamily: f.family }}
                      >
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Instant Live Couple Names Preview inside Text Tab */}
              <div
                style={{
                  gridColumn: '1 / -1',
                  borderRadius: '12px',
                  padding: '1.4rem 1.6rem',
                  backgroundImage: `linear-gradient(rgba(16,14,12,0.52), rgba(16,14,12,0.58)), url('${
                    settings.bgHero || '/assets/bg-hero.jpg'
                  }')`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                }}
              >
                <div
                  style={{
                    fontSize: '0.7rem',
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'rgba(255,255,255,0.72)',
                    marginBottom: '0.65rem'
                  }}
                >
                  Live Couple Names Preview (Line Breaks + Alignment / Justify)
                </div>

                <div
                  style={{
                    width: '100%',
                    fontFamily: resolveEnglishFont(
                      settings.namesFontEN || 'sacramento',
                      'sacramento'
                    ),
                    fontSize: `calc(2.35rem * ${settings.namesScaleEN || 1})`,
                    fontWeight: Number(settings.namesWeight || 400),
                    letterSpacing: `${settings.namesLetterSpacingEN || 0}em`,
                    wordSpacing: `${settings.namesWordSpacing || 0}em`,
                    lineHeight: Number(settings.namesLineHeight || 1.18),
                    textAlign: (settings.namesAlignEN ||
                      settings.namesAlign ||
                      'center') as 'left' | 'center' | 'right' | 'justify',
                    textAlignLast:
                      (settings.namesAlignEN || settings.namesAlign || 'center') ===
                      'justify'
                        ? 'justify'
                        : 'auto',
                    color: settings.namesColor || '#ffffff',
                    whiteSpace: 'pre-line',
                    textShadow: '0 3px 14px rgba(0,0,0,0.65)'
                  }}
                >
                  {settings.coupleNamesEN}
                </div>

                <div
                  dir="rtl"
                  style={{
                    width: '100%',
                    marginTop: '0.5rem',
                    fontFamily: resolveArabicFont(
                      settings.namesFontAR || 'arefruqaa',
                      'arefruqaa'
                    ),
                    fontSize: `calc(1.85rem * ${settings.namesScaleAR || 1})`,
                    fontWeight: Number(settings.namesWeight || 400),
                    wordSpacing: `${settings.namesWordSpacing || 0}em`,
                    lineHeight: Number(settings.namesLineHeight || 1.3),
                    textAlign: (settings.namesAlignAR ||
                      settings.namesAlign ||
                      'center') as 'left' | 'center' | 'right' | 'justify',
                    textAlignLast:
                      (settings.namesAlignAR || settings.namesAlign || 'center') ===
                      'justify'
                        ? 'justify'
                        : 'auto',
                    color: settings.namesColor || '#ffffff',
                    whiteSpace: 'pre-line',
                    textShadow: '0 3px 14px rgba(0,0,0,0.65)'
                  }}
                >
                  {settings.coupleNamesAR}
                </div>
              </div>
            </div>

            <div className="settings-grid">
              <div className="form-group">
                <label>Crest Monogram</label>
                <input
                  type="text"
                  value={settings.monogram}
                  onChange={(e) => updateField('monogram', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Curtain Date Pill</label>
                <input
                  type="text"
                  value={settings.curtainDatePill}
                  onChange={(e) =>
                    updateField('curtainDatePill', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>Wedding Date Display (EN)</label>
                <input
                  type="text"
                  value={settings.weddingDateEN}
                  onChange={(e) => updateField('weddingDateEN', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>تاريخ الزفاف (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.weddingDateAR}
                  onChange={(e) => updateField('weddingDateAR', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Countdown Target ISO (Beirut +02:00)</label>
                <input
                  type="text"
                  value={settings.weddingDateIso}
                  onChange={(e) =>
                    updateField('weddingDateIso', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>RSVP Cutoff ISO</label>
                <input
                  type="text"
                  value={settings.rsvpDeadlineIso}
                  onChange={(e) =>
                    updateField('rsvpDeadlineIso', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>Deadline Text (EN)</label>
                <input
                  type="text"
                  value={settings.rsvpDeadlineEN}
                  onChange={(e) =>
                    updateField('rsvpDeadlineEN', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>نص آخر مهلة (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.rsvpDeadlineAR}
                  onChange={(e) =>
                    updateField('rsvpDeadlineAR', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>Max Additional Guests (+1 up to +N)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={settings.maxPlusGuests}
                  onChange={(e) => updateField('maxPlusGuests', e.target.value)}
                />
              </div>
            </div>

            <hr
              style={{
                border: 'none',
                borderTop: '1px solid #eee7da',
                margin: '1.4rem 0'
              }}
            />

            {/* 2. Hero & Personal Invitation Copy */}
            <h4 style={{ color: 'var(--gold-dark)' }}>
              2. Hero &amp; Personal Invitation Welcome Copy
            </h4>
            <div className="settings-grid">
              <div className="form-group">
                <label>Hero Eyebrow (EN)</label>
                <input
                  type="text"
                  value={settings.heroEyebrowEN}
                  onChange={(e) => updateField('heroEyebrowEN', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>مقدمة الدعوة (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.heroEyebrowAR}
                  onChange={(e) => updateField('heroEyebrowAR', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Hero Invitation Sentence (EN)</label>
                <textarea
                  rows={2}
                  value={settings.heroLeadEN}
                  onChange={(e) => updateField('heroLeadEN', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>نص الدعوة الرئيسي (AR)</label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={settings.heroLeadAR}
                  onChange={(e) => updateField('heroLeadAR', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Personal Greeting Heading (EN)</label>
                <input
                  type="text"
                  value={settings.guestTitleDefaultEN}
                  onChange={(e) =>
                    updateField('guestTitleDefaultEN', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>عنوان الترحيب بالضيف (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.guestTitleDefaultAR}
                  onChange={(e) =>
                    updateField('guestTitleDefaultAR', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>Personal Greeting Text (EN)</label>
                <textarea
                  rows={2}
                  value={settings.guestBodyEN}
                  onChange={(e) => updateField('guestBodyEN', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>رسالة الترحيب (AR)</label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={settings.guestBodyAR}
                  onChange={(e) => updateField('guestBodyAR', e.target.value)}
                />
              </div>
            </div>

            <hr
              style={{
                border: 'none',
                borderTop: '1px solid #eee7da',
                margin: '1.4rem 0'
              }}
            />

            {/* 3. Unified Ceremony & Reception Location */}
            <h4 style={{ color: 'var(--gold-dark)' }}>
              3. Unified Ceremony &amp; Reception Location
            </h4>
            <div className="settings-grid">
              <div className="form-group">
                <label>Venue Name (EN)</label>
                <input
                  type="text"
                  value={settings.venueNameEN}
                  onChange={(e) => updateField('venueNameEN', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>اسم المكان / الكنيسة (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.venueNameAR}
                  onChange={(e) => updateField('venueNameAR', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Address / Subtitle (EN)</label>
                <input
                  type="text"
                  value={settings.venueAddressEN}
                  onChange={(e) =>
                    updateField('venueAddressEN', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>العنوان / المنطقة (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.venueAddressAR}
                  onChange={(e) =>
                    updateField('venueAddressAR', e.target.value)
                  }
                />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Google Maps Share Link</label>
                <input
                  type="url"
                  value={settings.locationMapUrl}
                  onChange={(e) =>
                    updateField('locationMapUrl', e.target.value)
                  }
                  placeholder="https://maps.app.goo.gl/..."
                />
              </div>
              <div className="form-group">
                <label>Latitude (for Embedded Map)</label>
                <input
                  type="text"
                  value={settings.locationLat}
                  onChange={(e) => updateField('locationLat', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Longitude (for Embedded Map)</label>
                <input
                  type="text"
                  value={settings.locationLng}
                  onChange={(e) => updateField('locationLng', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Interactive Embedded Map</label>
                <select
                  value={settings.showEmbeddedMap}
                  onChange={(e) =>
                    updateField('showEmbeddedMap', e.target.value)
                  }
                >
                  <option value="true">Shown inside Location Card</option>
                  <option value="false">Hidden (Button Only)</option>
                </select>
              </div>
            </div>

            <div className="settings-grid">
              <div className="form-group">
                <label>Ceremony Label (EN)</label>
                <input
                  type="text"
                  value={settings.ceremonyTitleEN}
                  onChange={(e) =>
                    updateField('ceremonyTitleEN', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>عنوان الإكليل (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.ceremonyTitleAR}
                  onChange={(e) =>
                    updateField('ceremonyTitleAR', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>Ceremony Time (EN)</label>
                <input
                  type="text"
                  value={settings.ceremonyTimeEN}
                  onChange={(e) =>
                    updateField('ceremonyTimeEN', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>وقت الإكليل (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.ceremonyTimeAR}
                  onChange={(e) =>
                    updateField('ceremonyTimeAR', e.target.value)
                  }
                />
              </div>

              <div className="form-group">
                <label>Show Reception Time Slot</label>
                <select
                  value={settings.showReceptionSchedule}
                  onChange={(e) =>
                    updateField('showReceptionSchedule', e.target.value)
                  }
                >
                  <option value="true">Visible</option>
                  <option value="false">Hidden</option>
                </select>
              </div>
              <div className="form-group">
                <label>Reception Label (EN)</label>
                <input
                  type="text"
                  value={settings.receptionTitleEN}
                  onChange={(e) =>
                    updateField('receptionTitleEN', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>عنوان الاستقبال (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.receptionTitleAR}
                  onChange={(e) =>
                    updateField('receptionTitleAR', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>Reception Time (EN)</label>
                <input
                  type="text"
                  value={settings.receptionTimeEN}
                  onChange={(e) =>
                    updateField('receptionTimeEN', e.target.value)
                  }
                />
              </div>
              <div className="form-group">
                <label>وقت الاستقبال (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.receptionTimeAR}
                  onChange={(e) =>
                    updateField('receptionTimeAR', e.target.value)
                  }
                />
              </div>
            </div>

            <hr
              style={{
                border: 'none',
                borderTop: '1px solid #eee7da',
                margin: '1.4rem 0'
              }}
            />

            {/* 4. Whish Money Gift Registry */}
            <h4 style={{ color: '#e31c3d' }}>4. Whish Money Gift Registry</h4>
            <div className="settings-grid">
              <div className="form-group">
                <label>Whish Registry Card</label>
                <select
                  value={settings.whishEnabled}
                  onChange={(e) => updateField('whishEnabled', e.target.value)}
                >
                  <option value="true">Visible on Invitation</option>
                  <option value="false">Hidden</option>
                </select>
              </div>
              <div className="form-group">
                <label>Whish Wedding Account ID</label>
                <input
                  type="text"
                  value={settings.whishNumber}
                  onChange={(e) => updateField('whishNumber', e.target.value)}
                  placeholder="20938930-03"
                />
              </div>
              <div className="form-group">
                <label>Whish App / Payment Deep Link</label>
                <input
                  type="url"
                  value={settings.whishLink}
                  onChange={(e) => updateField('whishLink', e.target.value)}
                  placeholder="https://whish.page.link/?link=https%3A%2F%2Fwhish.money&apn=money.whish.android&ibi=money.whish.iphone&isi=1284243483&efr=1"
                />
              </div>
              <div className="form-group">
                <label>Gift Title (EN)</label>
                <input
                  type="text"
                  value={settings.whishTitleEN}
                  onChange={(e) => updateField('whishTitleEN', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>عنوان الهدية (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={settings.whishTitleAR}
                  onChange={(e) => updateField('whishTitleAR', e.target.value)}
                />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Gift Message (EN)</label>
                <textarea
                  rows={2}
                  value={settings.whishTextEN}
                  onChange={(e) => updateField('whishTextEN', e.target.value)}
                />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>رسالة هدية الزفاف (AR)</label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={settings.whishTextAR}
                  onChange={(e) => updateField('whishTextAR', e.target.value)}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={savingSettings}
              className="btn-primary"
              style={{ marginTop: '0.5rem' }}
            >
              {savingSettings ? 'Saving...' : 'Save All Content'}
            </button>
          </section>
        )}

        {/* ====================================================
            TAB 4: GUEST LIST, RSVPS & WHATSAPP INVITES
           ==================================================== */}
        {activeTab === 'guests' && (
          <>
            <section className="admin-panel">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem'
                }}
              >
                <div>
                  <h3>
                    {editingExisting
                      ? `Editing Guest (${gCode})`
                      : 'Optional: Pre-Create Named Guest Link'}
                  </h3>
                  <p className="muted">
                    Guests can RSVP directly via your general WhatsApp link (
                    <code>{buildInviteUrl()}</code>), or you can create
                    named VIP links below.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => handleCopyLink('general', buildInviteUrl())}
                  >
                    {copiedCode === 'general'
                      ? 'General Link Copied ✓'
                      : 'Copy General Invite Link'}
                  </button>
                  {editingExisting && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setEditingExisting(false);
                        setGCode('');
                        setGNameEN('');
                        setGNameAR('');
                        setGSeats(5);
                      }}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </div>

              <form onSubmit={handleSaveGuest} className="guest-form-grid">
                <div className="form-group">
                  <label>Code</label>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <input
                      type="text"
                      value={gCode}
                      onChange={(e) => setGCode(e.target.value)}
                      placeholder="e.g. 9j3"
                      required
                      style={{ width: '100%' }}
                    />
                    <button
                      type="button"
                      title="Generate random code"
                      className="btn-ghost"
                      onClick={() => setGCode(generateRandomCode())}
                    >
                      <Sparkles size={15} />
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label>Guest Name (English)</label>
                  <input
                    type="text"
                    value={gNameEN}
                    onChange={(e) => setGNameEN(e.target.value)}
                    placeholder="e.g. Sako & Aimee"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>الاسم بالعربي (Arabic)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={gNameAR}
                    onChange={(e) => setGNameAR(e.target.value)}
                    placeholder="مثال: ساكو وإيمي"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Max Seats</label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={gSeats}
                    onChange={(e) => setGSeats(Number(e.target.value))}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingGuest}
                  className="btn-primary"
                  style={{ height: '44px' }}
                >
                  {savingGuest
                    ? 'Saving...'
                    : editingExisting
                      ? 'Update Guest'
                      : 'Save Guest'}
                </button>
              </form>
            </section>

            <section className="admin-panel">
              <div className="table-toolbar">
                <h3>RSVPs &amp; Guest List</h3>
                <div className="toolbar-controls">
                  <input
                    type="search"
                    placeholder="Search name or code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <select
                    value={filterStatus}
                    onChange={(e) =>
                      setFilterStatus(e.target.value as 'ALL' | RsvpStatus)
                    }
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Confirmed">Confirmed Only</option>
                    <option value="Declined">Declined Only</option>
                    <option value="Pending">Pending Only</option>
                  </select>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={refreshDashboard}
                    title="Refresh RSVPs"
                  >
                    <RefreshCw size={15} />
                  </button>
                </div>
              </div>

              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Guest Name</th>
                      <th>الاسم</th>
                      <th>Status</th>
                      <th>Attending</th>
                      <th>Share</th>
                      <th>Wishes</th>
                      <th>Updated</th>
                      <th>Manage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredGuests.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          style={{ textAlign: 'center', padding: '2rem' }}
                          className="muted"
                        >
                          No entries match the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredGuests.map((g) => (
                        <tr key={g.code}>
                          <td>
                            <strong>{g.code}</strong>
                          </td>
                          <td>{g.nameEN}</td>
                          <td
                            dir="rtl"
                            style={{
                              fontFamily: 'var(--font-amiri), serif',
                              fontSize: '1.05rem'
                            }}
                          >
                            {g.nameAR}
                          </td>
                          <td>
                            <span className={`status-tag ${g.status}`}>
                              {g.status}
                            </span>
                          </td>
                          <td>
                            {g.status === 'Confirmed' ? (
                              <strong>
                                {g.attendingSeats}{' '}
                                {g.attendingSeats > 1
                                  ? `(You +${g.attendingSeats - 1})`
                                  : '(Solo)'}
                              </strong>
                            ) : (
                              '0'
                            )}
                          </td>
                          <td>
                            <div className="action-cell">
                              <a
                                href={buildWhatsAppShareUrl(g)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-sm btn-whatsapp"
                              >
                                <Send size={12} /> WhatsApp
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyLink(g.code, buildInviteUrl(g.code))
                                }
                                className="btn-sm btn-link"
                              >
                                {copiedCode === g.code ? (
                                  <>
                                    <Check size={12} /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} /> Link
                                  </>
                                )}
                              </button>
                            </div>
                          </td>
                          <td style={{ maxWidth: '220px' }}>
                            {g.message || '—'}
                          </td>
                          <td>
                            {g.updatedAt ? g.updatedAt.slice(0, 10) : '—'}
                          </td>
                          <td>
                            <div className="action-cell">
                              <button
                                type="button"
                                onClick={() => handleEditRow(g)}
                                className="btn-sm btn-link"
                                title="Edit guest"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(g.code)}
                                className="btn-sm btn-danger-sm"
                                title="Delete guest"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
