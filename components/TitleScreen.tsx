'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import { LogOut, Play, Users, Volume2, VolumeX } from 'lucide-react';
import type { User } from 'firebase/auth';
import { resolveBackdrop } from '@/lib/media-assets';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { Campaign } from '@/lib/types';

interface TitleScreenProps {
  user: User | null;
  authLoading: boolean;
  savedCampaigns: Campaign[];
  sfxMuted: boolean;
  onStartNewStory: () => void;
  onContinueCampaign: (campaign: Campaign) => void;
  onOpenVault: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onToggleSfx: () => void;
}

export function TitleScreen({
  user,
  authLoading,
  savedCampaigns,
  sfxMuted,
  onStartNewStory,
  onContinueCampaign,
  onOpenVault,
  onSignIn,
  onSignOut,
  onToggleSfx,
}: TitleScreenProps) {
  const latestCampaign = savedCampaigns.find((c) => c.status === 'active') ?? savedCampaigns[0];

  // Enter or Space launches the primary CTA from the Title Screen
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStartNewStory();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStartNewStory]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0E0F12] select-none">
      {/* Atmospheric full-bleed 35mm dusk café key-art backdrop with subtle camera drift */}
      <motion.div
        initial={{ scale: 1.04, opacity: 0.7 }}
        animate={{ scale: 1.0, opacity: 1 }}
        transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-0"
      >
        <Image
          src={resolveBackdrop('scene_cafe_dusk')}
          alt="Rain-streaked urban corner café glowing with amber pendant lamps at dusk"
          fill
          priority
          sizes="100vw"
          referrerPolicy="no-referrer"
          className="object-cover object-center"
        />
      </motion.div>

      {/* Measured cinematic contrast scrim ensuring WCAG AA readability over calm negative space */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0E0F12]/95 via-[#0E0F12]/70 to-[#0E0F12]/25"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#0E0F12]/90 via-transparent to-[#0E0F12]/50"
      />

      {/* Perimeter Top-Right Controls: Audio Toggle & Cloud Account */}
      <div className="absolute top-6 right-8 z-20 flex items-center gap-4">
        <button
          type="button"
          onClick={onToggleSfx}
          aria-label={sfxMuted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#A1A4AE] hover:text-[#F4F1EA] bg-[#181A20]/80 border border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{sfxMuted ? 'Muted' : 'Sound On'}</span>
        </button>

        {user ? (
          <div className="flex items-center gap-3 px-3.5 py-2 rounded-lg bg-[#181A20]/85 border border-white/10">
            <span className="text-xs text-[#F4F1EA] font-medium max-w-[160px] truncate">
              {user.displayName || user.email}
            </span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 text-xs text-[#A1A4AE] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={authLoading}
            label={authLoading ? 'Signing in...' : 'Sign in with Google'}
          />
        )}
      </div>

      {/* Main Hero Lockup seated in the calm left negative space */}
      <div className="relative z-10 h-full flex flex-col justify-between px-10 md:px-20 py-14 max-w-2xl">
        <div className="text-xs tracking-wide text-[#A1A4AE] flex items-center gap-2.5">
          <span>Interactive Drama</span>
          <span aria-hidden="true">·</span>
          <span>Live Voice &amp; Video</span>
          <span aria-hidden="true">·</span>
          <span>Character Cards</span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8"
        >
          {/* Bespoke inline SVG Title Lockup */}
          <div className="space-y-4">
            <svg
              viewBox="0 0 460 112"
              role="img"
              aria-label="After Hours"
              className="w-full max-w-[440px] h-auto overflow-visible"
            >
              <line
                x1="2"
                y1="14"
                x2="58"
                y2="14"
                stroke="#D98A3C"
                strokeWidth="2"
              />
              <text
                x="0"
                y="76"
                fill="#F4F1EA"
                fontFamily="var(--font-display), Georgia, serif"
                fontSize="68"
                fontWeight="600"
                letterSpacing="-1.5"
              >
                After Hours
              </text>
              <line
                x1="2"
                y1="96"
                x2="388"
                y2="96"
                stroke="rgba(244, 241, 234, 0.18)"
                strokeWidth="1"
              />
            </svg>

            <p className="text-base md:text-lg text-[#D5D2CA] leading-relaxed max-w-lg text-balance">
              Sit across from realistic characters in live voice and video. Shape your opening scene with the live Story Architect, bring in your own PNG V2 or JSON character cards, and steer the night with natural voice commands.
            </p>
          </div>

          {/* Primary Focal CTA + Quiet Secondary Actions */}
          <div className="flex flex-wrap items-center gap-5 pt-1">
            <button
              type="button"
              onClick={onStartNewStory}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-sm font-semibold hover:bg-[#E59B50] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D98A3C]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Story</span>
            </button>

            {latestCampaign && (
              <button
                type="button"
                onClick={() => onContinueCampaign(latestCampaign)}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-[#181A20]/90 border border-white/15 text-[#F4F1EA] text-sm font-medium hover:border-white/30 hover:bg-[#22252E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Continue: {latestCampaign.title}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenVault}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#D5D2CA] hover:text-[#F4F1EA] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0 px-2 py-2"
            >
              <Users className="w-4 h-4" />
              <span>Character Vault</span>
            </button>
          </div>

          {!user && (
            <p className="text-xs text-[#A1A4AE] max-w-md">
              Sign in with Google anytime to sync your stories and imported character cards to the cloud and back up full-resolution PNG cards to Google Drive.
            </p>
          )}
        </motion.div>

        {/* Single flat control-hint line */}
        <div className="text-xs font-mono text-[#A1A4AE] tracking-normal">
          Enter Start · Voice On · Click to Interact · Esc Pause
        </div>
      </div>
    </div>
  );
}
