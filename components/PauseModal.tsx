'use client';

import { sfx } from '@/lib/sfx';
import { X, PauseCircle, RotateCcw, Home, FileText } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onOpenJournal: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({ isOpen, onClose, onOpenJournal, onReturnTitle }: Props) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
      <div className="relative w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl text-center space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <PauseCircle className="w-5 h-5 text-rose-500" />
            <h3 className="font-bold text-base text-white">Scene Paused</h3>
          </div>
          <button onClick={() => { sfx.playClick(); onClose(); }} className="text-zinc-400 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => { sfx.playClick(); onClose(); }}
            className="w-full bg-zinc-800 hover:bg-zinc-750 text-zinc-200 py-3 rounded-xl text-xs font-semibold transition"
          >
            Resume Scene
          </button>

          <button
            onClick={() => { sfx.playClick(); onClose(); onOpenJournal(); }}
            className="w-full bg-zinc-800 hover:bg-zinc-750 text-zinc-200 py-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <FileText className="w-4 h-4 text-indigo-400" />
            <span>View Journal & Transcript</span>
          </button>

          <button
            onClick={() => { sfx.playClick(); onReturnTitle(); }}
            className="w-full bg-rose-600/10 border border-rose-500/20 hover:bg-rose-600/20 text-rose-400 py-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <Home className="w-4 h-4" />
            <span>Return to Title Screen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
