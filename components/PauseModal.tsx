'use client';

import { useEffect, useState } from 'react';
import { HardDrive, Home, Play, Sparkles } from 'lucide-react';
import type { Campaign, DialogueMessage } from '@/lib/types';

interface PauseModalProps {
  open: boolean;
  campaign: Campaign;
  messages: DialogueMessage[];
  onResume: () => void;
  onOpenBackup: () => void;
  onReturnToArchitect: () => void;
  onExitToTitle: () => void;
  onUpdateSummary: (summary: string) => void;
}

export function PauseModal({
  open,
  campaign,
  messages,
  onResume,
  onOpenBackup,
  onReturnToArchitect,
  onExitToTitle,
  onUpdateSummary,
}: PauseModalProps) {
  const [recap, setRecap] = useState(campaign.summary);
  const [loadingRecap, setLoadingRecap] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const fetchRecap = async () => {
      if (messages.length < 2) {
        setRecap(campaign.summary);
        return;
      }
      setLoadingRecap(true);
      try {
        const res = await fetch('/api/recap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'recap',
            campaign,
            messages,
          }),
        });
        const data = (await res.json()) as { summary?: string };
        if (active && res.ok && data.summary) {
          setRecap(data.summary);
          onUpdateSummary(data.summary);
        }
      } catch {
        // Keep existing summary cleanly
      } finally {
        if (active) setLoadingRecap(false);
      }
    };
    void fetchRecap();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        className="w-full max-w-lg rounded-xl bg-[#16181F] border border-white/12 p-8 space-y-6 shadow-2xl"
      >
        <div className="space-y-1">
          <div className="text-xs font-mono text-[#A1A4AE]">Scene Paused</div>
          <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
            {campaign.title}
          </h2>
          <p className="text-xs text-[#A1A4AE]">
            {campaign.sceneTitle} · {campaign.sceneTimeOfDay.replace('_', ' ')}
          </p>
        </div>

        <div className="p-4 rounded-lg bg-[#0E0F12] border border-white/10 space-y-2">
          <div className="text-xs font-medium text-[#D98A3C]">Chapter So Far</div>
          <p className="text-sm text-[#E6E3DC] leading-relaxed">
            {loadingRecap ? 'Summarizing recent moments...' : recap || campaign.protagonistPremise}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center py-2 border-y border-white/8">
          <div>
            <div className="text-xs text-[#A1A4AE]">Trust</div>
            <div className="font-mono text-lg font-semibold text-[#5FA882] tabular-nums">
              {campaign.trust}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#A1A4AE]">Warmth</div>
            <div className="font-mono text-lg font-semibold text-[#D98A3C] tabular-nums">
              {campaign.warmth}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#A1A4AE]">Tension</div>
            <div className="font-mono text-lg font-semibold text-[#C85A5A] tabular-nums">
              {campaign.tension}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-sm font-semibold hover:bg-[#E59B50] transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Scene</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenBackup}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E212B] border border-white/10 text-xs font-medium text-[#F4F1EA] hover:border-white/25 transition-colors cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 text-[#D98A3C]" />
              <span>Drive Backup</span>
            </button>

            <button
              type="button"
              onClick={onReturnToArchitect}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E212B] border border-white/10 text-xs font-medium text-[#F4F1EA] hover:border-white/25 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D98A3C]" />
              <span>Story Architect</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium text-[#A1A4AE] hover:text-[#F4F1EA] transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Exit to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
}
