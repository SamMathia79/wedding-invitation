import type { Metadata } from 'next';
import { GOOGLE_FONTS_HREF } from '@/lib/fonts';
import './globals.css';

function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return 'https://samer-and-rafca.vercel.app';
}

export const metadata: Metadata = {
  metadataBase: new URL(getBaseUrl()),
  title: 'Samer & Rafca — Wedding Invitation | دعوة زفاف سامر ماتيا ورفقا شلش',
  description:
    'We joyfully invite you to celebrate our wedding on JANUARY 3, 2027 at Church of the Nativity of the Lord • يسرّنا دعوتكم لمشاركتنا فرحتنا يوم ٣ كانون الثاني ٢٠٢٧'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
      </head>
      <body>{children}</body>
    </html>
  );
}
