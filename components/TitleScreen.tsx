'use client';

import { CharacterCard, GameScene } from '@/lib/types';
import { PRESET_CHARACTERS, PRESET_SCENES } from '@/lib/presets';
import { sfx } from '@/lib/sfx';
import { GoogleSignInButton } from './GoogleSignInButton';
import { User } from '@/lib/firebase';
import { Sparkles, Users, Mic, Video, ShieldCheck, FolderUp, ArrowRight } from 'lucide-react';

interface Props {
  user: User | null;
  onUserChange: (user: User | null) => void;
  onSelectCharacter: (char: CharacterCard, scene: GameScene) => void;
  onOpenArchitect: () => void;
  onOpenVault: () => void;
  onOpenDriveBackup: () => void;
}

export function TitleScreen({
  user,
  onUserChange,
  onSelectCharacter,
  onOpenArchitect,
  onOpenVault,
  onOpenDriveBackup
}: Props) {
  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between overflow-hidden film-grain">
      {/* Background Cinematic Backdrop */}
      <div className="absolute inset-0 z-0 opacity-30 pointer-events-none">
        <img
          src="https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&q=80&w=1600"
          alt="Backdrop"
          className="w-full h-full object-cover filter blur-sm scale-105 animate-pulse"
          style={{ animationDuration: '10s' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/80 to-transparent" />
      </div>

      {/* Header */}
      <header className="relative z-10 max-w-7xl mx-auto w-full px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-rose-900/40">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold tracking-wider uppercase text-lg text-white">PersonaLive</h1>
            <p className="text-xs text-zinc-400">Cinematic AI Role-Play Stage</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => { sfx.playClick(); onOpenDriveBackup(); }}
            className="flex items-center gap-2 text-xs font-medium text-zinc-300 bg-zinc-900/80 border border-zinc-800 hover:border-zinc-700 px-3.5 py-2 rounded-xl transition"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Drive Backup</span>
          </button>
          <GoogleSignInButton user={user} onUserChange={onUserChange} />
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 max-w-7xl mx-auto w-full px-6 py-12 flex flex-col items-center text-center my-auto">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold tracking-wider uppercase mb-6 backdrop-blur-md">
          <Mic className="w-3.5 h-3.5 animate-pulse" /> Live Voice & Video Natural Roleplay
        </div>

        <h2 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white max-w-3xl leading-tight mb-6">
          Step Into Living, Breathing Dramatic Encounters.
        </h2>

        <p className="text-lg text-zinc-400 max-w-2xl mb-10 leading-relaxed">
          Interact with deeply nuanced AI characters through natural voice commands and real-time vision. Build stories with your live AI Story Architect or import V2 character cards.
        </p>

        {/* Action Triggers */}
        <div className="flex flex-wrap items-center justify-center gap-4 mb-16">
          <button
            onClick={() => { sfx.playClick(); onOpenArchitect(); }}
            className="flex items-center gap-3 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white px-8 py-4 rounded-2xl font-semibold text-base shadow-xl shadow-rose-900/30 transition transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <Sparkles className="w-5 h-5" />
            <span>Story Architect Onboarding</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => { sfx.playClick(); onOpenVault(); }}
            className="flex items-center gap-3 bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-7 py-4 rounded-2xl font-semibold text-base backdrop-blur-md transition transform hover:-translate-y-0.5"
          >
            <Users className="w-5 h-5 text-indigo-400" />
            <span>Character Vault & Card Import</span>
          </button>
        </div>

        {/* Featured Cast Presets */}
        <div className="w-full max-w-5xl">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-sm font-semibold tracking-wider text-zinc-400 uppercase text-left">Featured Contemporary Cast</h3>
            <span className="text-xs text-zinc-500">Click any card to launch live stage</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PRESET_CHARACTERS.map((char, idx) => {
              const scene = PRESET_SCENES[idx] || PRESET_SCENES[0];
              return (
                <div
                  key={char.id}
                  onClick={() => { sfx.playChime(); onSelectCharacter(char, scene); }}
                  className="group relative bg-zinc-900/70 border border-zinc-800 hover:border-rose-500/50 rounded-2xl p-5 text-left cursor-pointer transition transform hover:-translate-y-1 overflow-hidden backdrop-blur-md flex flex-col justify-between shadow-xl"
                >
                  <div className="absolute inset-0 opacity-10 group-hover:opacity-20 transition">
                    <img src={char.avatarUrl} alt={char.name} className="w-full h-full object-cover" />
                  </div>

                  <div className="relative z-10">
                    <div className="flex items-center gap-3 mb-4">
                      <img src={char.avatarUrl} alt={char.name} className="w-14 h-14 rounded-xl object-cover border border-zinc-700 shadow-md" />
                      <div>
                        <h4 className="font-bold text-white group-hover:text-rose-400 transition">{char.name}</h4>
                        <p className="text-xs text-zinc-400 line-clamp-1">{char.tagline}</p>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300 line-clamp-2 mb-4 leading-relaxed">{char.description}</p>
                  </div>

                  <div className="relative z-10 flex items-center justify-between pt-4 border-t border-zinc-800/80 text-xs text-zinc-400">
                    <span className="flex items-center gap-1.5"><Video className="w-3.5 h-3.5 text-indigo-400" /> {scene.title}</span>
                    <span className="text-rose-400 font-medium group-hover:underline">Start Live &rarr;</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 max-w-7xl mx-auto w-full px-6 py-6 text-center text-xs text-zinc-600 border-t border-zinc-900">
        PersonaLive RPG Studio • Powered by Gemini Live API & Google Cloud
      </footer>
    </div>
  );
}
