import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PersonaLive RPG Studio — After Hours',
  description:
    'Immersive realistic role-play game with AI characters, V2 character card import, live voice/video chat, playable Genie 4 worlds, and Story Architect onboarding.',
  openGraph: {
    title: 'PersonaLive RPG Studio — After Hours',
    description:
      'Immersive realistic role-play game with AI characters, V2 character card import, live voice/video chat, playable Genie 4 worlds, and Story Architect onboarding.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PersonaLive RPG Studio — After Hours',
    description:
      'Immersive realistic role-play game with AI characters, V2 character card import, live voice/video chat, playable Genie 4 worlds, and Story Architect onboarding.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${jakarta.variable} ${ibmMono.variable}`}
    >
      <body className="bg-[#0E0F12] text-[#F3EFEA] antialiased selection:bg-[#D98A3C]/30 selection:text-[#F3EFEA]" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
