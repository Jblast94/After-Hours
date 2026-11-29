import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'After Hours',
  description:
    'A realistic contemporary drama role-play game with live voice, webcam video, natural voice commands, an AI Story Architect, PNG V2/JSON character card import, Firebase cloud sync, and Google Drive backup.',
  openGraph: {
    title: 'After Hours',
    description:
      'Realistic contemporary drama role-play with live voice, webcam presence, natural voice commands, and PNG V2 character cards.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'After Hours',
    description:
      'Realistic contemporary drama role-play with live voice, webcam presence, natural voice commands, and PNG V2 character cards.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${plusJakarta.variable} ${ibmPlexMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#0E0F12] text-[#F4F1EA] font-sans antialiased selection:bg-[#D98A3C]/30 selection:text-[#F4F1EA] overflow-hidden"
      >
        {children}
      </body>
    </html>
  );
}
