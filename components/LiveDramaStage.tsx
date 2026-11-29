'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Camera,
  CameraOff,
  Command,
  HardDrive,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Send,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { resolveBackdrop, resolveCharacterPortrait } from '@/lib/media-assets';
import { SCENE_PRESETS } from '@/lib/presets';
import { sfx } from '@/lib/sfx';
import {
  FIELD_LIMITS,
  VALID_TIMES_OF_DAY,
  clampGauge,
  truncateStr,
  type ActiveDrawer,
  type Campaign,
  type CharacterCard,
  type DialogueMessage,
  type TimeOfDay,
} from '@/lib/types';
import { useLiveSession, type LiveToolCall } from '@/hooks/use-live-session';

interface LiveDramaStageProps {
  campaign: Campaign;
  activeCharacter: CharacterCard;
  roster: CharacterCard[];
  messages: DialogueMessage[];
  activeDrawer: ActiveDrawer;
  sfxMuted: boolean;
  sendingText: boolean;
  onSetDrawer: (drawer: ActiveDrawer) => void;
  onToggleSfx: () => void;
  onPause: () => void;
  onUpdateCampaign: (updater: (prev: Campaign) => Campaign) => void;
  onAppendMessage: (
    speaker: 'user' | 'character' | 'director',
    speakerName: string,
    characterId: string,
    modality: 'voice' | 'text' | 'command',
    content: string
  ) => void;
  onSendTextTurn: (text: string) => Promise<void>;
  onApplyRoleplayToolCalls: (calls: LiveToolCall[]) => Promise<
    Array<{ id: string; name: string; response: Record<string, unknown> }>
  >;
  commandBanner: string | null;
  onDismissBanner: () => void;
}

export function LiveDramaStage({
  campaign,
  activeCharacter,
  roster,
  messages,
  activeDrawer,
  sfxMuted,
  sendingText,
  onSetDrawer,
  onToggleSfx,
  onPause,
  onAppendMessage,
  onSendTextTurn,
  onApplyRoleplayToolCalls,
  commandBanner,
  onDismissBanner,
}: LiveDramaStageProps) {
  const [composerText, setComposerText] = useState('');
  const [liveUserSubtitle, setLiveUserSubtitle] = useState('');
  const [liveCharSubtitle, setLiveCharSubtitle] = useState('');

  const inputBufRef = useRef('');
  const outputBufRef = useRef('');
  const characterRef = useRef(activeCharacter);
  const campaignRef = useRef(campaign);

  useEffect(() => {
    characterRef.current = activeCharacter;
  }, [activeCharacter]);

  useEffect(() => {
    campaignRef.current = campaign;
  }, [campaign]);

  const {
    status: liveStatus,
    micMuted: liveMicMuted,
    cameraActive: liveCameraActive,
    isSpeaking: liveIsSpeaking,
    errorMessage: liveErrorMessage,
    connect: liveConnect,
    disconnect: liveDisconnect,
    toggleMicMute: liveToggleMicMute,
    toggleCamera: liveToggleCamera,
    attachVideoElement: liveAttachVideo,
    sendLiveText,
    clearError: liveClearError,
  } = useLiveSession({
    onInputTranscript: (chunk) => {
      inputBufRef.current += chunk;
      setLiveUserSubtitle(inputBufRef.current);
    },
    onOutputTranscript: (chunk) => {
      outputBufRef.current += chunk;
      setLiveCharSubtitle(outputBufRef.current);
    },
    onTurnComplete: () => {
      const spokenUser = inputBufRef.current.trim();
      const spokenChar = outputBufRef.current.trim();
      inputBufRef.current = '';
      outputBufRef.current = '';
      setLiveUserSubtitle('');
      setLiveCharSubtitle('');

      if (spokenUser) {
        onAppendMessage(
          'user',
          campaignRef.current.protagonistName,
          characterRef.current.id,
          'voice',
          spokenUser
        );
      }
      if (spokenChar) {
        onAppendMessage(
          'character',
          characterRef.current.name,
          characterRef.current.id,
          'voice',
          spokenChar
        );
      }
    },
    onToolCall: onApplyRoleplayToolCalls,
  });

  // Disconnect live stream if the user switches characters mid-live so the new voice persona initializes cleanly
  const prevCharIdRef = useRef(activeCharacter.id);
  useEffect(() => {
    if (prevCharIdRef.current !== activeCharacter.id) {
      const wasLive = liveStatus === 'live';
      prevCharIdRef.current = activeCharacter.id;
      if (wasLive) {
        const recentTranscript = messages
          .slice(-8)
          .map((m) => `${m.speakerName}: ${m.content}`)
          .join('\n');
        void liveConnect({
          mode: 'roleplay',
          voiceName: activeCharacter.voiceName,
          campaign,
          character: activeCharacter,
          roster,
          recentTranscript,
        });
      }
    }
  }, [activeCharacter, campaign, liveConnect, liveStatus, messages, roster]);

  // Esc key cleanly pauses and releases media streams
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeDrawer !== 'none') {
          onSetDrawer('none');
        } else {
          liveDisconnect();
          onPause();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeDrawer, liveDisconnect, onPause, onSetDrawer]);

  const handleToggleVoice = useCallback(() => {
    sfx.playTap();
    if (liveStatus === 'live' || liveStatus === 'connecting') {
      liveDisconnect();
      return;
    }
    const recentTranscript = messages
      .slice(-10)
      .map((m) => `${m.speakerName}: ${m.content}`)
      .join('\n');
    void liveConnect({
      mode: 'roleplay',
      voiceName: activeCharacter.voiceName,
      campaign,
      character: activeCharacter,
      roster,
      recentTranscript,
    });
  }, [activeCharacter, campaign, liveConnect, liveDisconnect, liveStatus, messages, roster]);

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = composerText.trim();
    if (!trimmed) return;
    setComposerText('');

    if (liveStatus === 'live') {
      onAppendMessage(
        'user',
        campaign.protagonistName,
        activeCharacter.id,
        'text',
        trimmed
      );
      sendLiveText(trimmed);
    } else {
      await onSendTextTurn(trimmed);
    }
  };

  const portrait = resolveCharacterPortrait(activeCharacter.avatarUrl);
  const lastCharacterMessage = [...messages]
    .reverse()
    .find((m) => m.speaker === 'character');
  const subtitleText =
    liveCharSubtitle ||
    (liveUserSubtitle ? `${campaign.protagonistName}: ${liveUserSubtitle}` : '') ||
    lastCharacterMessage?.content ||
    activeCharacter.firstMessage;
  const subtitleSpeaker = liveCharSubtitle
    ? activeCharacter.name
    : liveUserSubtitle
      ? campaign.protagonistName
      : lastCharacterMessage?.speakerName || activeCharacter.name;

  // Dynamic atmospheric tint based on scene time-of-day and tension
  const tensionTint =
    campaign.tension >= 70
      ? 'from-[#1D1114]/75 via-[#0E0F12]/40 to-[#0E0F12]/90'
      : campaign.sceneTimeOfDay === 'morning' || campaign.sceneTimeOfDay === 'afternoon'
        ? 'from-[#16181F]/65 via-[#0E0F12]/35 to-[#0E0F12]/88'
        : 'from-[#0E0F12]/75 via-[#0E0F12]/40 to-[#0E0F12]/92';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0E0F12] select-none">
      {/* 1. Full-Bleed Photorealistic Scene Backdrop (>=85% unobstructed playfield) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={campaign.sceneId}
          initial={{ opacity: 0.4, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0.3 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0"
        >
          <Image
            src={resolveBackdrop(campaign.sceneId)}
            alt={campaign.sceneTitle}
            fill
            priority
            sizes="100vw"
            referrerPolicy="no-referrer"
            className="object-cover object-center"
          />
        </motion.div>
      </AnimatePresence>

      {/* Atmospheric Film Scrim */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-b ${tensionTint} pointer-events-none`}
      />

      {/* 2. Centerpiece Realistic Character Portrait Stage */}
      <div className="absolute inset-0 flex items-center justify-center pb-24 pt-20 px-6 pointer-events-none">
        <motion.div
          key={activeCharacter.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative flex flex-col items-center"
        >
          <div
            className={`relative w-[240px] sm:w-[290px] md:w-[320px] aspect-[3/4] rounded-xl overflow-hidden bg-[#181A20] border transition-all duration-200 shadow-2xl ${
              liveIsSpeaking
                ? 'border-[#D98A3C] ring-2 ring-[#D98A3C]/45 scale-[1.01]'
                : 'border-white/15'
            }`}
          >
            {portrait ? (
              typeof portrait === 'string' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={portrait}
                  alt={activeCharacter.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Image
                  src={portrait}
                  alt={activeCharacter.name}
                  fill
                  priority
                  sizes="320px"
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              )
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#232631] to-[#12141A] p-6 text-center">
                <span className="font-display text-5xl text-[#D98A3C] mb-3">
                  {activeCharacter.name.slice(0, 1)}
                </span>
                <span className="text-sm font-medium text-[#F4F1EA]">
                  {activeCharacter.name}
                </span>
                <span className="text-xs text-[#A1A4AE] mt-1">{activeCharacter.role}</span>
              </div>
            )}

            {/* Subtle bottom vignette inside portrait frame */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0E0F12]/90 via-[#0E0F12]/40 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-3 px-4 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display text-lg font-semibold text-[#F4F1EA] leading-tight truncate">
                  {activeCharacter.name}
                </div>
                <div className="text-xs text-[#D5D2CA] truncate">{activeCharacter.role}</div>
              </div>
              {liveStatus === 'live' && (
                <span className="text-[11px] font-mono text-[#D98A3C] shrink-0">
                  {liveIsSpeaking ? 'Speaking' : 'Listening'}
                </span>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* 3. Low-Occlusion Perimeter HUD Overlay (pointer-events-none wrapper) */}
      <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 md:p-7">
        {/* Top Perimeter Row */}
        <div className="flex items-start justify-between gap-4">
          {/* Top-Left: Scene Context (Unboxed clean typographic metadata) */}
          <div className="pointer-events-auto max-w-md space-y-1">
            <h1 className="font-display text-xl md:text-2xl font-semibold text-[#F4F1EA] leading-tight">
              {campaign.sceneTitle}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#D5D2CA]">
              <span>{campaign.sceneTimeOfDay.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[280px]">{campaign.sceneMood}</span>
            </div>
          </div>

          {/* Top-Right: Relationship Readouts (tabular-nums) + Quiet Drawer Controls */}
          <div className="pointer-events-auto flex flex-col items-end gap-2.5">
            {/* Tabular-nums Relationship Cluster */}
            <div className="flex items-center gap-4 px-4 py-2 rounded-lg bg-[#0E0F12]/80 border border-white/10 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-[#A1A4AE]">Trust</span>
                <span className="font-mono font-semibold text-[#5FA882] tabular-nums">
                  {campaign.trust}
                </span>
              </div>
              <span aria-hidden="true" className="text-white/15">
                /
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[#A1A4AE]">Warmth</span>
                <span className="font-mono font-semibold text-[#D98A3C] tabular-nums">
                  {campaign.warmth}
                </span>
              </div>
              <span aria-hidden="true" className="text-white/15">
                /
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[#A1A4AE]">Tension</span>
                <span className="font-mono font-semibold text-[#C85A5A] tabular-nums">
                  {campaign.tension}
                </span>
              </div>
            </div>

            {/* Utility Drawer Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => {
                  sfx.playTap();
                  onSetDrawer(activeDrawer === 'transcript' ? 'none' : 'transcript');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  activeDrawer === 'transcript'
                    ? 'bg-[#D98A3C] text-[#0E0F12] border-[#D98A3C]'
                    : 'bg-[#0E0F12]/80 text-[#E6E3DC] border-white/10 hover:border-white/25'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Dialogue</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.playTap();
                  onSetDrawer(activeDrawer === 'vault' ? 'none' : 'vault');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  activeDrawer === 'vault'
                    ? 'bg-[#D98A3C] text-[#0E0F12] border-[#D98A3C]'
                    : 'bg-[#0E0F12]/80 text-[#E6E3DC] border-white/10 hover:border-white/25'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Cast</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.playTap();
                  onSetDrawer(activeDrawer === 'journal' ? 'none' : 'journal');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  activeDrawer === 'journal'
                    ? 'bg-[#D98A3C] text-[#0E0F12] border-[#D98A3C]'
                    : 'bg-[#0E0F12]/80 text-[#E6E3DC] border-white/10 hover:border-white/25'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Journal</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.playTap();
                  onSetDrawer(activeDrawer === 'backup' ? 'none' : 'backup');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  activeDrawer === 'backup'
                    ? 'bg-[#D98A3C] text-[#0E0F12] border-[#D98A3C]'
                    : 'bg-[#0E0F12]/80 text-[#E6E3DC] border-white/10 hover:border-white/25'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>Backup</span>
              </button>

              <button
                type="button"
                onClick={onToggleSfx}
                aria-label={sfxMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="p-1.5 rounded-lg bg-[#0E0F12]/80 border border-white/10 text-[#D5D2CA] hover:text-[#F4F1EA] hover:border-white/25 transition-colors cursor-pointer"
              >
                {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  liveDisconnect();
                  onPause();
                }}
                aria-label="Pause game"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E0F12]/80 border border-white/10 text-xs font-medium text-[#E6E3DC] hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Area: Optional Corner Webcam Self-Preview + Cinema Subtitle + Control Rail */}
        <div className="relative flex flex-col items-center gap-3 w-full max-w-3xl mx-auto">
          {/* Compact Webcam Preview (No backdrop-filter over video) */}
          {liveCameraActive && (
            <div className="pointer-events-auto fixed bottom-28 left-6 w-44 aspect-video rounded-lg overflow-hidden border border-white/20 bg-black shadow-xl">
              <video
                ref={liveAttachVideo}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <div className="absolute bottom-1.5 left-2 text-[10px] font-mono text-[#F4F1EA] bg-black/70 px-1.5 py-0.5 rounded">
                Camera Live
              </div>
            </div>
          )}

          {/* Voice Command / System Feedback Toast */}
          <AnimatePresence>
            {(commandBanner || liveErrorMessage) && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-3 border ${
                  liveErrorMessage
                    ? 'bg-[#2A1517]/95 border-[#C85A5A]/50 text-[#F4D6D6]'
                    : 'bg-[#181A20]/95 border-[#D98A3C]/40 text-[#F4F1EA]'
                }`}
              >
                <span>{liveErrorMessage || commandBanner}</span>
                <button
                  type="button"
                  onClick={() => {
                    liveClearError();
                    onDismissBanner();
                  }}
                  className="text-[#A1A4AE] hover:text-[#F4F1EA] cursor-pointer"
                >
                  Close
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Cinema Subtitle Strip */}
          <div className="pointer-events-auto w-full px-5 py-3 rounded-lg bg-[#0E0F12]/80 border border-white/10 text-center">
            <div className="text-[11px] font-medium text-[#D98A3C] mb-0.5">
              {subtitleSpeaker}
            </div>
            <p className="text-sm md:text-[15px] text-[#F4F1EA] leading-relaxed line-clamp-3">
              {subtitleText}
            </p>
          </div>

          {/* Unified Voice + Camera + Text Control Rail */}
          <div className="pointer-events-auto w-full flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-2 rounded-xl bg-[#181A20]/95 border border-white/12 shadow-xl">
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                liveStatus === 'live'
                  ? 'bg-[#C85A5A] text-white hover:bg-[#D66A6A]'
                  : 'bg-[#D98A3C] text-[#0E0F12] hover:bg-[#E59B50]'
              }`}
            >
              <Mic className="w-4 h-4" />
              <span>
                {liveStatus === 'connecting'
                  ? 'Connecting...'
                  : liveStatus === 'live'
                    ? 'End Voice'
                    : 'Start Live Voice'}
              </span>
            </button>

            {liveStatus === 'live' && (
              <button
                type="button"
                onClick={liveToggleMicMute}
                aria-label={liveMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#0E0F12] border border-white/12 text-xs font-medium text-[#F4F1EA] hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {liveMicMuted ? (
                  <MicOff className="w-4 h-4 text-[#C85A5A]" />
                ) : (
                  <Mic className="w-4 h-4 text-[#5FA882]" />
                )}
                <span>{liveMicMuted ? 'Muted' : 'Mic On'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void liveToggleCamera()}
              disabled={liveStatus !== 'live'}
              title={
                liveStatus === 'live'
                  ? 'Toggle live webcam presence'
                  : 'Start Live Voice to enable webcam presence'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                liveCameraActive
                  ? 'bg-[#D98A3C]/15 border-[#D98A3C] text-[#F4F1EA]'
                  : 'bg-[#0E0F12] border-white/12 text-[#D5D2CA] hover:border-white/25'
              }`}
            >
              {liveCameraActive ? (
                <Camera className="w-4 h-4 text-[#D98A3C]" />
              ) : (
                <CameraOff className="w-4 h-4" />
              )}
              <span>Camera</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                onSetDrawer(activeDrawer === 'commands' ? 'none' : 'commands');
              }}
              aria-label="Voice command guide"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#0E0F12] border border-white/12 text-xs font-medium text-[#D5D2CA] hover:text-[#F4F1EA] hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Command className="w-4 h-4" />
              <span className="hidden md:inline">Commands</span>
            </button>

            {/* Inline Text Turn Input */}
            <form onSubmit={handleComposerSubmit} className="flex-1 min-w-[180px] flex items-center gap-2">
              <input
                type="text"
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder={
                  liveStatus === 'live'
                    ? `Speak to ${activeCharacter.name} or type a line...`
                    : `Say or do something with ${activeCharacter.name}...`
                }
                className="flex-1 min-w-0 px-3.5 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] placeholder:text-[#6E7280] focus:outline-none focus:border-[#D98A3C]"
              />
              <button
                type="submit"
                disabled={sendingText || !composerText.trim()}
                aria-label="Send dialogue"
                className="inline-flex items-center justify-center p-2.5 rounded-lg bg-[#F4F1EA] text-[#0E0F12] hover:bg-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Shared helper for mapping raw voice/text tool args into normalized Campaign mutations */
export function buildSceneUpdateFromArgs(
  prev: Campaign,
  args: Record<string, unknown>
): Campaign {
  const rawId = String(args.sceneId ?? '');
  const matchedPreset =
    SCENE_PRESETS.find((s) => s.id === rawId) ??
    SCENE_PRESETS.find((s) =>
      String(args.sceneTitle ?? '')
        .toLowerCase()
        .includes(s.backdropKey.split('_')[0])
    ) ??
    SCENE_PRESETS[0];

  const rawTod = String(args.sceneTimeOfDay ?? matchedPreset.timeOfDay) as TimeOfDay;
  const sceneTimeOfDay = VALID_TIMES_OF_DAY.includes(rawTod) ? rawTod : matchedPreset.timeOfDay;

  return {
    ...prev,
    sceneId: matchedPreset.id,
    sceneTitle: truncateStr(
      String(args.sceneTitle ?? matchedPreset.title),
      FIELD_LIMITS.SCENE_TITLE
    ),
    sceneLocation: truncateStr(
      String(args.sceneLocation ?? matchedPreset.location),
      FIELD_LIMITS.SCENE_LOCATION
    ),
    sceneTimeOfDay,
    sceneMood: truncateStr(
      String(args.sceneMood ?? matchedPreset.mood),
      FIELD_LIMITS.SCENE_MOOD
    ),
  };
}

export function buildRelationshipUpdateFromArgs(
  prev: Campaign,
  args: Record<string, unknown>
): Campaign {
  const trustDelta = Math.max(-20, Math.min(20, Number(args.trustDelta ?? 0) || 0));
  const warmthDelta = Math.max(-20, Math.min(20, Number(args.warmthDelta ?? 0) || 0));
  const tensionDelta = Math.max(-20, Math.min(20, Number(args.tensionDelta ?? 0) || 0));
  return {
    ...prev,
    trust: clampGauge(prev.trust + trustDelta),
    warmth: clampGauge(prev.warmth + warmthDelta),
    tension: clampGauge(prev.tension + tensionDelta),
  };
}
