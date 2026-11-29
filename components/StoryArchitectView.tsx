'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Play,
  Send,
  Upload,
  UserPlus,
  Video,
} from 'lucide-react';
import { resolveBackdrop, resolveCharacterPortrait } from '@/lib/media-assets';
import { SCENE_PRESETS } from '@/lib/presets';
import { sfx } from '@/lib/sfx';
import {
  FIELD_LIMITS,
  VALID_TIMES_OF_DAY,
  VALID_VOICES,
  sanitizeId,
  truncateStr,
  type Campaign,
  type CharacterCard,
  type TimeOfDay,
  type VoiceName,
} from '@/lib/types';
import { useLiveSession, type LiveToolCall } from '@/hooks/use-live-session';

interface ArchitectTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface StoryArchitectViewProps {
  campaign: Campaign;
  roster: CharacterCard[];
  ownerId: string;
  onUpdateCampaign: (updater: (prev: Campaign) => Campaign) => void;
  onAddCharacter: (character: CharacterCard) => void;
  onOpenVault: () => void;
  onLaunchStory: () => void;
  onBackToTitle: () => void;
}

export function StoryArchitectView({
  campaign,
  roster,
  ownerId,
  onUpdateCampaign,
  onAddCharacter,
  onOpenVault,
  onLaunchStory,
  onBackToTitle,
}: StoryArchitectViewProps) {
  const [turns, setTurns] = useState<ArchitectTurn[]>([
    {
      id: 'arch_welcome',
      role: 'assistant',
      content:
        'Welcome to After Hours. Tell me who you want to play tonight, which setting feels right, or describe a new character you want to meet—or tap Start Live Voice to build the opening scene out loud.',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [liveDraftInput, setLiveDraftInput] = useState('');
  const [liveDraftOutput, setLiveDraftOutput] = useState('');

  const inputTranscriptBufRef = useRef('');
  const outputTranscriptBufRef = useRef('');
  const turnSeqRef = useRef(1);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const campaignRef = useRef(campaign);
  const rosterRef = useRef(roster);

  useEffect(() => {
    campaignRef.current = campaign;
  }, [campaign]);

  useEffect(() => {
    rosterRef.current = roster;
  }, [roster]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, liveDraftInput, liveDraftOutput]);

  const applyArchitectToolCalls = useCallback(
    async (calls: LiveToolCall[]) => {
      const results: Array<{ id: string; name: string; response: Record<string, unknown> }> = [];
      let shouldLaunch = false;

      for (const call of calls) {
        const args = call.args ?? {};

        if (call.name === 'set_protagonist') {
          onUpdateCampaign((prev) => ({
            ...prev,
            title: args.campaignTitle
              ? truncateStr(String(args.campaignTitle), FIELD_LIMITS.CAMPAIGN_TITLE)
              : prev.title,
            protagonistName: args.protagonistName
              ? truncateStr(String(args.protagonistName), FIELD_LIMITS.PROTAGONIST_NAME)
              : prev.protagonistName,
            protagonistRole: args.protagonistRole
              ? truncateStr(String(args.protagonistRole), FIELD_LIMITS.PROTAGONIST_ROLE)
              : prev.protagonistRole,
            protagonistPremise: args.protagonistPremise
              ? truncateStr(String(args.protagonistPremise), FIELD_LIMITS.PROTAGONIST_PREMISE)
              : prev.protagonistPremise,
          }));
          sfx.playCommandConfirm();
          setNotice('Updated protagonist brief.');
          results.push({ id: call.id, name: call.name, response: { updated: true } });
        } else if (call.name === 'select_scene') {
          const requestedId = String(args.sceneId ?? 'scene_cafe_dusk');
          const preset = SCENE_PRESETS.find((s) => s.id === requestedId) ?? SCENE_PRESETS[0];
          const rawTod = String(args.sceneTimeOfDay ?? preset.timeOfDay) as TimeOfDay;
          const sceneTimeOfDay = VALID_TIMES_OF_DAY.includes(rawTod) ? rawTod : preset.timeOfDay;
          onUpdateCampaign((prev) => ({
            ...prev,
            sceneId: preset.id,
            sceneTitle: args.sceneTitle
              ? truncateStr(String(args.sceneTitle), FIELD_LIMITS.SCENE_TITLE)
              : preset.title,
            sceneLocation: args.sceneLocation
              ? truncateStr(String(args.sceneLocation), FIELD_LIMITS.SCENE_LOCATION)
              : preset.location,
            sceneTimeOfDay,
            sceneMood: args.sceneMood
              ? truncateStr(String(args.sceneMood), FIELD_LIMITS.SCENE_MOOD)
              : preset.mood,
          }));
          sfx.playSceneShift();
          setNotice(`Opening scene set to ${String(args.sceneTitle ?? preset.title)}.`);
          results.push({ id: call.id, name: call.name, response: { sceneSelected: preset.id } });
        } else if (call.name === 'select_character') {
          const targetName = String(args.characterName ?? '').toLowerCase();
          const matched = rosterRef.current.find(
            (c) =>
              c.name.toLowerCase().includes(targetName) ||
              targetName.includes(c.name.toLowerCase())
          );
          if (matched) {
            onUpdateCampaign((prev) => ({
              ...prev,
              activeCharacterId: matched.id,
            }));
            sfx.playCommandConfirm();
            setNotice(`Selected ${matched.name} as your scene partner.`);
            results.push({
              id: call.id,
              name: call.name,
              response: { selected: matched.name },
            });
          } else {
            results.push({
              id: call.id,
              name: call.name,
              response: {
                error: `Character "${String(args.characterName ?? '')}" was not found in roster.`,
              },
            });
          }
        } else if (call.name === 'create_character_draft') {
          const name = truncateStr(String(args.name ?? 'New Character'), FIELD_LIMITS.CHAR_NAME);
          const requestedVoice = String(args.voiceName ?? 'Kore') as VoiceName;
          const voiceName = VALID_VOICES.includes(requestedVoice) ? requestedVoice : 'Kore';
          const newChar: CharacterCard = {
            id: sanitizeId(`char_${name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`, 'char'),
            ownerId,
            name,
            role: truncateStr(String(args.role ?? 'Contemporary Character'), FIELD_LIMITS.CHAR_ROLE),
            tagline: truncateStr(
              String(args.tagline ?? args.role ?? 'Created with Story Architect'),
              FIELD_LIMITS.CHAR_TAGLINE
            ),
            personality: truncateStr(
              String(args.personality ?? 'Grounded, perceptive, emotionally real.'),
              FIELD_LIMITS.CHAR_PERSONALITY
            ),
            description: truncateStr(
              String(args.description ?? ''),
              FIELD_LIMITS.CHAR_DESCRIPTION
            ),
            scenario: truncateStr(
              String(args.scenario ?? campaignRef.current.sceneLocation),
              FIELD_LIMITS.CHAR_SCENARIO
            ),
            firstMessage: truncateStr(
              String(args.firstMessage ?? `Glad you made it tonight.`),
              FIELD_LIMITS.CHAR_FIRST_MESSAGE
            ),
            systemPrompt:
              'Portray this character as a realistic adult in contemporary drama. Keep spoken dialogue natural, grounded, and concise.',
            voiceName,
            avatarUrl: '',
            sourceFormat: 'custom',
            tags: ['Co-Created', 'Contemporary'],
          };
          onAddCharacter(newChar);
          onUpdateCampaign((prev) => ({ ...prev, activeCharacterId: newChar.id }));
          sfx.playCardImport();
          setNotice(`Created ${newChar.name} and added to your cast.`);
          results.push({
            id: call.id,
            name: call.name,
            response: { created: newChar.name, id: newChar.id },
          });
        } else if (call.name === 'launch_story') {
          shouldLaunch = true;
          results.push({ id: call.id, name: call.name, response: { launching: true } });
        } else {
          results.push({ id: call.id, name: call.name, response: { ok: true } });
        }
      }

      if (shouldLaunch) {
        window.setTimeout(() => {
          onLaunchStory();
        }, 700);
      }

      return results;
    },
    [onAddCharacter, onLaunchStory, onUpdateCampaign, ownerId]
  );

  const {
    status: liveStatus,
    micMuted: liveMicMuted,
    cameraActive: liveCameraActive,
    isSpeaking: liveIsSpeaking,
    micLevel: liveMicLevel,
    connect: liveConnect,
    disconnect: liveDisconnect,
    toggleMicMute: liveToggleMicMute,
    toggleCamera: liveToggleCamera,
    attachVideoElement: liveAttachVideo,
    sendLiveText,
  } = useLiveSession({
    onInputTranscript: (chunk) => {
      inputTranscriptBufRef.current += chunk;
      setLiveDraftInput(inputTranscriptBufRef.current);
    },
    onOutputTranscript: (chunk) => {
      outputTranscriptBufRef.current += chunk;
      setLiveDraftOutput(outputTranscriptBufRef.current);
    },
    onTurnComplete: () => {
      const userSpeech = inputTranscriptBufRef.current.trim();
      const assistantSpeech = outputTranscriptBufRef.current.trim();
      inputTranscriptBufRef.current = '';
      outputTranscriptBufRef.current = '';
      setLiveDraftInput('');
      setLiveDraftOutput('');

      setTurns((prev) => {
        const next = [...prev];
        if (userSpeech) {
          turnSeqRef.current += 1;
          next.push({ id: `u_${turnSeqRef.current}`, role: 'user', content: userSpeech });
        }
        if (assistantSpeech) {
          turnSeqRef.current += 1;
          next.push({ id: `a_${turnSeqRef.current}`, role: 'assistant', content: assistantSpeech });
        }
        return next;
      });
    },
    onToolCall: applyArchitectToolCalls,
    onError: (msg) => setNotice(msg),
  });

  const handleToggleLiveVoice = () => {
    sfx.playTap();
    if (liveStatus === 'live' || liveStatus === 'connecting') {
      liveDisconnect();
    } else {
      void liveConnect({
        mode: 'architect',
        voiceName: 'Zephyr',
        campaign,
        roster,
      });
    }
  };

  const handleSendText = useCallback(
    async (overrideText?: string) => {
      const trimmed = (overrideText ?? inputText).trim();
      if (!trimmed || sending) return;
      setInputText('');

      if (liveStatus === 'live') {
        turnSeqRef.current += 1;
        setTurns((prev) => [
          ...prev,
          { id: `u_${turnSeqRef.current}`, role: 'user', content: trimmed },
        ]);
        sendLiveText(trimmed);
        return;
      }

      turnSeqRef.current += 1;
      const userTurn: ArchitectTurn = {
        id: `u_${turnSeqRef.current}`,
        role: 'user',
        content: trimmed,
      };
      const priorTurns = turns;
      setTurns([...priorTurns, userTurn]);
      setSending(true);
      setNotice(null);

      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            campaign: campaignRef.current,
            roster: rosterRef.current,
            history: priorTurns.map((t) => ({ role: t.role, content: t.content })),
          }),
        });
        const data = (await res.json()) as {
          text?: string;
          toolCalls?: LiveToolCall[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Unable to reach Story Architect.');
        }

        if (data.toolCalls && data.toolCalls.length > 0) {
          await applyArchitectToolCalls(data.toolCalls);
        }

        if (data.text) {
          turnSeqRef.current += 1;
          setTurns((prev) => [
            ...prev,
            { id: `a_${turnSeqRef.current}`, role: 'assistant', content: data.text! },
          ]);
        }
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Story Architect failed to respond.');
      } finally {
        setSending(false);
      }
    },
    [applyArchitectToolCalls, inputText, liveStatus, sendLiveText, sending, turns]
  );

  const activeCharacter =
    roster.find((c) => c.id === campaign.activeCharacterId) ?? roster[0];

  const handleEnterScene = () => {
    liveDisconnect();
    sfx.playSceneShift();
    onLaunchStory();
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0E0F12] flex flex-col">
      {/* Subtle atmospheric backdrop matching currently chosen opening scene */}
      <div className="absolute inset-0 opacity-30 pointer-events-none">
        <Image
          src={resolveBackdrop(campaign.sceneId)}
          alt={campaign.sceneTitle}
          fill
          sizes="100vw"
          referrerPolicy="no-referrer"
          className="object-cover"
        />
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0E0F12]/90 via-[#0E0F12]/85 to-[#0E0F12]/95 pointer-events-none"
      />

      {/* Minimal Header */}
      <header className="relative z-10 flex items-center justify-between gap-6 px-6 md:px-10 py-4 border-b border-white/10">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => {
              liveDisconnect();
              onBackToTitle();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A4AE] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Title</span>
          </button>
          <span aria-hidden="true" className="text-white/20">
            /
          </span>
          <h1 className="font-display text-lg font-semibold text-[#F4F1EA] truncate">
            Story Architect
          </h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-[#D5D2CA] hover:text-[#F4F1EA] bg-[#181A20] border border-white/10 hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Card</span>
          </button>

          <button
            type="button"
            onClick={handleEnterScene}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-xs font-semibold hover:bg-[#E59B50] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Enter Scene</span>
          </button>
        </div>
      </header>

      {/* Main Two-Column Studio */}
      <main className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6 px-6 md:px-10 py-6 max-w-[1440px] w-full mx-auto">
        {/* Left Column: Live AI Story Architect Conversation (Voice + Video + Text) */}
        <section className="lg:col-span-6 flex flex-col min-h-0 bg-[#181A20]/90 border border-white/10 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F1EA]">
                Live Creation Assistant
              </h2>
              <p className="text-xs text-[#A1A4AE]">
                Speak naturally or type to shape your protagonist, opening scene, or a new character.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleLiveVoice}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  liveStatus === 'live'
                    ? 'bg-[#C85A5A] text-white hover:bg-[#D66A6A]'
                    : 'bg-[#D98A3C] text-[#0E0F12] hover:bg-[#E59B50]'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>
                  {liveStatus === 'connecting'
                    ? 'Connecting...'
                    : liveStatus === 'live'
                      ? 'End Voice'
                      : 'Start Live Voice'}
                </span>
              </button>

              {liveStatus === 'live' && (
                <>
                  <button
                    type="button"
                    onClick={liveToggleMicMute}
                    aria-label={liveMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                    className="p-2 rounded-lg bg-[#0E0F12] border border-white/15 text-[#F4F1EA] hover:border-white/30 transition-colors cursor-pointer"
                  >
                    {liveMicMuted ? (
                      <MicOff className="w-4 h-4 text-[#C85A5A]" />
                    ) : (
                      <Mic className="w-4 h-4 text-[#5FA882]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void liveToggleCamera()}
                    aria-label={liveCameraActive ? 'Disable camera' : 'Enable camera'}
                    className="p-2 rounded-lg bg-[#0E0F12] border border-white/15 text-[#F4F1EA] hover:border-white/30 transition-colors cursor-pointer"
                  >
                    {liveCameraActive ? (
                      <Camera className="w-4 h-4 text-[#D98A3C]" />
                    ) : (
                      <CameraOff className="w-4 h-4 text-[#A1A4AE]" />
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Live Voice Status & Optional Camera Preview */}
          {liveStatus === 'live' && (
            <div className="px-6 py-3 bg-[#12141A] border-b border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-end gap-0.5 h-4 w-8 shrink-0" aria-hidden="true">
                  {[0.4, 0.85, 1, 0.7, 0.5].map((mult, idx) => (
                    <span
                      key={idx}
                      className="w-1 rounded-sm bg-[#D98A3C] transition-transform duration-100"
                      style={{
                        height: '100%',
                        transform: `scaleY(${Math.max(
                          0.18,
                          liveIsSpeaking ? 0.55 + ((idx * 17) % 4) * 0.12 : liveMicLevel * mult
                        )})`,
                      }}
                    />
                  ))}
                </div>
                <span className="text-xs font-mono text-[#D5D2CA] truncate">
                  {liveIsSpeaking
                    ? 'Architect speaking...'
                    : liveMicMuted
                      ? 'Microphone muted'
                      : 'Listening live · speak naturally'}
                </span>
              </div>

              {liveCameraActive && (
                <div className="relative w-24 aspect-video rounded overflow-hidden border border-white/15 shrink-0 bg-black">
                  <video
                    ref={liveAttachVideo}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                </div>
              )}
            </div>
          )}

          {/* Conversation Thread */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col ${
                  turn.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <span className="text-[11px] text-[#A1A4AE] mb-1">
                  {turn.role === 'user' ? 'You' : 'Story Architect'}
                </span>
                <div
                  className={`max-w-[88%] px-4 py-3 rounded-lg text-sm leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-[#D98A3C]/15 border border-[#D98A3C]/35 text-[#F4F1EA]'
                      : 'bg-[#0E0F12]/90 border border-white/10 text-[#E6E3DC]'
                  }`}
                >
                  {turn.content}
                </div>
              </div>
            ))}

            {liveDraftInput && (
              <div className="flex flex-col items-end opacity-80">
                <span className="text-[11px] text-[#A1A4AE] mb-1">You (live)</span>
                <div className="max-w-[88%] px-4 py-3 rounded-lg text-sm bg-[#D98A3C]/10 border border-[#D98A3C]/25 text-[#F4F1EA]">
                  {liveDraftInput}
                </div>
              </div>
            )}

            {liveDraftOutput && (
              <div className="flex flex-col items-start opacity-80">
                <span className="text-[11px] text-[#A1A4AE] mb-1">Story Architect (live)</span>
                <div className="max-w-[88%] px-4 py-3 rounded-lg text-sm bg-[#0E0F12]/80 border border-white/10 text-[#E6E3DC]">
                  {liveDraftOutput}
                </div>
              </div>
            )}

            {sending && (
              <div className="text-xs text-[#A1A4AE]">Story Architect is composing...</div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Quick Starters & Text Input */}
          <div className="px-6 py-4 border-t border-white/10 space-y-3 bg-[#13151B]">
            {notice && (
              <div className="text-xs text-[#D98A3C] flex items-center justify-between gap-2">
                <span>{notice}</span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="text-[#A1A4AE] hover:text-[#F4F1EA] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {[
                'Build a tense reunion premise',
                'Create a new bookstore owner character',
                'Move opening to the rooftop terrace',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleSendText(prompt)}
                  className="px-2.5 py-1.5 rounded-md text-xs text-[#D5D2CA] bg-[#181A20] border border-white/10 hover:border-white/25 hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendText();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  liveStatus === 'live'
                    ? 'Speak aloud or type a note to the Architect...'
                    : 'Describe your character, mood, or opening hook...'
                }
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] placeholder:text-[#6E7280] focus:outline-none focus:border-[#D98A3C]"
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                aria-label="Send message"
                className="inline-flex items-center justify-center p-2.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] hover:bg-[#E59B50] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>

        {/* Right Column: Live Editable Story Brief */}
        <section className="lg:col-span-6 flex flex-col min-h-0 bg-[#181A20]/90 border border-white/10 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F1EA]">
                Opening Story Brief
              </h2>
              <p className="text-xs text-[#A1A4AE]">
                Updates automatically as you talk—or edit any field directly.
              </p>
            </div>
            <span className="text-xs font-mono text-[#A1A4AE] tabular-nums">
              {roster.length} cast ready
            </span>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Story Title & Protagonist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#A1A4AE]">Story Title</span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.CAMPAIGN_TITLE}
                  value={campaign.title}
                  onChange={(e) =>
                    onUpdateCampaign((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#A1A4AE]">Your Name</span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.PROTAGONIST_NAME}
                  value={campaign.protagonistName}
                  onChange={(e) =>
                    onUpdateCampaign((prev) => ({ ...prev, protagonistName: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#A1A4AE]">Your Role &amp; Background</span>
              <input
                type="text"
                maxLength={FIELD_LIMITS.PROTAGONIST_ROLE}
                value={campaign.protagonistRole}
                onChange={(e) =>
                  onUpdateCampaign((prev) => ({ ...prev, protagonistRole: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#A1A4AE]">Opening Premise</span>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.PROTAGONIST_PREMISE}
                value={campaign.protagonistPremise}
                onChange={(e) =>
                  onUpdateCampaign((prev) => ({ ...prev, protagonistPremise: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C] resize-none"
              />
            </label>

            {/* Opening Scene Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#A1A4AE]">Opening Location</span>
                <span className="text-xs text-[#A1A4AE]">{campaign.sceneTimeOfDay.replace('_', ' ')}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SCENE_PRESETS.map((scene) => {
                  const selected = campaign.sceneId === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => {
                        sfx.playTap();
                        onUpdateCampaign((prev) => ({
                          ...prev,
                          sceneId: scene.id,
                          sceneTitle: scene.title,
                          sceneLocation: scene.location,
                          sceneTimeOfDay: scene.timeOfDay,
                          sceneMood: scene.mood,
                        }));
                      }}
                      className={`group relative rounded-lg overflow-hidden text-left border transition-all cursor-pointer ${
                        selected
                          ? 'border-[#D98A3C] ring-1 ring-[#D98A3C]/50'
                          : 'border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="relative h-20 w-full">
                        <Image
                          src={resolveBackdrop(scene.id)}
                          alt={scene.title}
                          fill
                          sizes="240px"
                          referrerPolicy="no-referrer"
                          className="object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0E0F12]/90 via-[#0E0F12]/30 to-transparent" />
                      </div>
                      <div className="p-2.5 bg-[#12141A]">
                        <div className="text-xs font-semibold text-[#F4F1EA] truncate">
                          {scene.title}
                        </div>
                        <div className="text-[11px] text-[#A1A4AE] truncate">
                          {scene.timeOfDay.replace('_', ' ')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Cast Partner Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#A1A4AE]">Opening Scene Partner</span>
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="inline-flex items-center gap-1.5 text-xs text-[#D98A3C] hover:text-[#E59B50] transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Import PNG V2 / JSON</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {roster.slice(0, 6).map((char) => {
                  const selected = activeCharacter?.id === char.id;
                  const portrait = resolveCharacterPortrait(char.avatarUrl);
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => {
                        sfx.playTap();
                        onUpdateCampaign((prev) => ({
                          ...prev,
                          activeCharacterId: char.id,
                        }));
                      }}
                      className={`flex items-center gap-3 p-2.5 rounded-lg text-left border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#D98A3C]/12 border-[#D98A3C]'
                          : 'bg-[#12141A] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="relative w-11 h-14 rounded overflow-hidden shrink-0 bg-[#1F222C] flex items-center justify-center">
                        {portrait ? (
                          typeof portrait === 'string' ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={portrait}
                              alt={char.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Image
                              src={portrait}
                              alt={char.name}
                              fill
                              sizes="44px"
                              referrerPolicy="no-referrer"
                              className="object-cover"
                            />
                          )
                        ) : (
                          <span className="font-display text-sm text-[#D98A3C]">
                            {char.name.slice(0, 1)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F4F1EA] truncate">
                          {char.name}
                        </div>
                        <div className="text-[11px] text-[#A1A4AE] truncate">{char.role}</div>
                        <div className="text-[11px] font-mono text-[#7C808D]">
                          {char.voiceName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-white/10 bg-[#13151B] flex items-center justify-between gap-4">
            <div className="text-xs text-[#A1A4AE] flex items-center gap-2 min-w-0">
              <Video className="w-4 h-4 text-[#D98A3C] shrink-0" />
              <span className="truncate">
                Voice, webcam presence, and text chat are all available once the scene opens.
              </span>
            </div>
            <button
              type="button"
              onClick={handleEnterScene}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-sm font-semibold hover:bg-[#E59B50] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Enter Scene</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
