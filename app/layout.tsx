import type {Metadata} from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PersonaLive RPG Studio',
  description: 'Immersive realistic role-play game with AI characters, V2 character card import, live voice/video chat, and Story Architect onboarding.',
  openGraph: {
    title: 'PersonaLive RPG Studio',
    description: 'Immersive realistic role-play game with AI characters, V2 character card import, live voice/video chat, and Story Architect onboarding.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PersonaLive RPG Studio',
    description: 'Immersive realistic role-play game with AI characters, V2 character card import, live voice/video chat, and Story Architect onboarding.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" className="dark">
      <body suppressHydrationWarning className="bg-zinc-950 text-zinc-100 min-h-screen overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
