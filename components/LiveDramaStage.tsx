'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { CharacterCard, GameScene } from '@/lib/types';
import { useLiveSession } from '@/hooks/use-live-session';
import { sfx } from '@/lib/sfx';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Heart,
  FileText,
  Pause,
  Sparkles,
  MessageSquare,
  Send,
  AlertCircle,
} from 'lucide-react';

interface Props {
  character: CharacterCard;
  scene: GameScene;
  onBack: () => void;
  onOpenJournal: () => void;
  onOpenPause: () => void;
  onTranscriptChange?: (entries: { sender: string; text: string }[]) => void;
}

export function LiveDramaStage({
  character,
  scene,
  onBack,
  onOpenJournal,
  onOpenPause,
  onTranscriptChange,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [relationship, setRelationship] = useState(character.relationship);
  const [textInput, setTextInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatLog, setChatLog] = useState<{ senderName: string; text: string }[]>([
    { senderName: character.name, text: character.firstMessage },
  ]);
  const [activeTab, setActiveTab] = useState<'video' | 'chat'>('video');

  const handleLiveTranscript = useCallback((entry: { sender: string; text: string }) => {
    setChatLog((prev) => [...prev, { senderName: entry.sender, text: entry.text }]);
  }, []);

  const {
    isConnected,
    isSpeaking,
    liveError,
    micEnabled,
    videoEnabled,
    setMicEnabled,
    setVideoEnabled,
    connect,
    disconnect,
  } = useLiveSession(character, { onTranscript: handleLiveTranscript });

  useEffect(() => {
    void connect(videoRef.current);
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  useEffect(() => {
    onTranscriptChange?.(
      chatLog.map((m) => ({ sender: m.senderName, text: m.text }))
    );
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatLog, onTranscriptChange]);

  const handleSendText = async () => {
    if (!textInput.trim() || sending) return;
    sfx.playClick();
    const userText = textInput.trim();
    setTextInput('');
    setChatError(null);
    setSending(true);
    const newLog = [...chatLog, { senderName: 'You', text: userText }];
    setChatLog(newLog);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character, messages: newLog, userMessage: userText }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to get response');
      }
      if (data.reply) {
        setChatLog((prev) => [...prev, { senderName: character.name, text: data.reply }]);
        sfx.playChime();
        setRelationship((r) => Math.min(100, Math.max(0, r + 1)));
      }
    } catch (err) {
      console.error('Chat error:', err);
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between overflow-hidden film-grain">
      {/* Background Atmosphere Image */}
      <div className="absolute inset-0 z-0 opacity-20 pointer-events-none">
        <img src={scene.backgroundUrl} alt={scene.title} className="w-full h-full object-cover filter blur-md" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/80 to-zinc-950/40" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 max-w-7xl mx-auto w-full px-6 py-4 flex items-center justify-between border-b border-zinc-900/80 bg-zinc-950/40 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <button
            onClick={() => {
              sfx.playClick();
              disconnect();
              onBack();
            }}
            className="flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white bg-zinc-900/80 border border-zinc-800 px-3.5 py-2 rounded-xl transition"
          >
            <PhoneOff className="w-4 h-4 text-rose-400" />
            <span>End Stage</span>
          </button>
          <div>
            <h2 className="font-bold text-sm text-white flex items-center gap-2">
              {scene.title}
              <span className="text-xs font-normal text-zinc-400">• {scene.timeOfDay}</span>
            </h2>
            <p className="text-xs text-zinc-400">{scene.mood}</p>
          </div>
        </div>

        {/* Relationship Gauge & Controls */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-zinc-900/80 border border-zinc-800 px-4 py-2 rounded-xl backdrop-blur-md">
            <Heart className="w-4 h-4 text-rose-500 fill-rose-500 animate-pulse" />
            <div className="text-xs">
              <span className="text-zinc-400 mr-1.5">Affinity:</span>
              <span className="font-bold text-white">{relationship}%</span>
            </div>
          </div>

          <button
            onClick={() => {
              sfx.playClick();
              onOpenJournal();
            }}
            className="flex items-center gap-2 text-xs font-medium text-zinc-300 bg-zinc-900/80 border border-zinc-800 hover:border-zinc-700 px-3.5 py-2 rounded-xl transition"
          >
            <FileText className="w-4 h-4 text-indigo-400" />
            <span>Journal</span>
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              onOpenPause();
            }}
            className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 hover:border-zinc-700 text-zinc-300 transition"
            title="Pause Menu"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Stage Grid */}
      <main className="relative z-10 max-w-7xl mx-auto w-full px-6 py-6 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left / Center: Character Video & Visual Stage */}
        <div className="lg:col-span-8 flex flex-col items-center justify-center h-full gap-3">
          <div className="relative w-full max-w-3xl aspect-[16/10] bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl flex items-center justify-center group">
            <img
              src={character.avatarUrl}
              alt={character.name}
              className={`absolute inset-0 w-full h-full object-cover transition duration-700 ${
                isSpeaking ? 'scale-105 brightness-110' : 'scale-100 brightness-90'
              }`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent opacity-80" />

            {/* Live Speaking Indicator Overlay */}
            {isSpeaking && (
              <div className="absolute top-6 left-6 flex items-center gap-2 bg-rose-600/90 text-white px-4 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md shadow-lg animate-pulse">
                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                {character.name} is speaking...
              </div>
            )}

            {/* Connection Status Badge */}
            <div className="absolute top-6 right-6 flex items-center gap-2 bg-zinc-900/80 border border-zinc-800 px-3 py-1.5 rounded-full text-xs font-medium backdrop-blur-md">
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-emerald-400 animate-pulse' : liveError ? 'bg-rose-400' : 'bg-amber-400'
                }`}
              />
              <span className="text-zinc-300">
                {isConnected ? 'Live Voice Active' : liveError ? 'Text Fallback Mode' : 'Connecting Live...'}
              </span>
            </div>

            {/* Character Name & Tagline Banner at bottom of stage */}
            <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between">
              <div>
                <h3 className="text-2xl font-bold text-white mb-1 drop-shadow-md">{character.name}</h3>
                <p className="text-sm text-zinc-300 drop-shadow">{character.tagline}</p>
              </div>

              {/* User Webcam Small Preview */}
              <div className="relative w-32 h-24 bg-zinc-950 border border-zinc-700 rounded-xl overflow-hidden shadow-xl">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover transform -scale-x-100 transition-opacity ${
                    videoEnabled ? 'opacity-100' : 'opacity-20'
                  }`}
                />
                <span className="absolute bottom-1 left-1.5 text-[10px] text-zinc-400 bg-zinc-900/80 px-1.5 py-0.5 rounded">
                  {videoEnabled ? 'You (Cam)' : 'Cam Off'}
                </span>
              </div>
            </div>
          </div>

          {liveError && (
            <div className="w-full max-w-3xl flex items-center gap-2 bg-rose-950/50 border border-rose-500/30 text-rose-200 px-4 py-2.5 rounded-xl text-xs">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{liveError}</span>
            </div>
          )}
        </div>

        {/* Right Panel: Transcript & Text Fallback / Actions */}
        <div className="lg:col-span-4 h-full flex flex-col bg-zinc-900/80 border border-zinc-800 rounded-3xl overflow-hidden backdrop-blur-md shadow-2xl">
          {/* Tab Switcher */}
          <div className="flex border-b border-zinc-800">
            <button
              onClick={() => setActiveTab('video')}
              className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-2 transition ${
                activeTab === 'video'
                  ? 'text-rose-400 border-b-2 border-rose-500 bg-zinc-900/50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-4 h-4" /> Live Transcript
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-2 transition ${
                activeTab === 'chat'
                  ? 'text-rose-400 border-b-2 border-rose-500 bg-zinc-900/50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MessageSquare className="w-4 h-4" /> Text Dialogue
            </button>
          </div>

          {/* Transcript / Chat Log */}
          <div className="flex-1 p-4 overflow-y-auto space-y-4 max-h-[420px]">
            {chatLog.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.senderName === 'You' ? 'items-end' : 'items-start'}`}>
                <span className="text-[10px] text-zinc-500 mb-1 px-1">{m.senderName}</span>
                <div
                  className={`p-3 rounded-2xl text-xs leading-relaxed max-w-[85%] ${
                    m.senderName === 'You'
                      ? 'bg-rose-600 text-white rounded-br-sm'
                      : 'bg-zinc-800/80 border border-zinc-700/60 text-zinc-200 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {chatError && (
            <div className="px-4 py-2 text-[11px] text-rose-400 bg-rose-950/30 border-t border-rose-900/40">
              {chatError}
            </div>
          )}

          {/* Text input for fallback / typing */}
          <div className="p-3 border-t border-zinc-800 bg-zinc-900/90 flex items-center gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSendText()}
              placeholder="Whisper or reply in text..."
              disabled={sending}
              className="flex-1 bg-zinc-950 border border-zinc-800 focus:border-rose-500 text-zinc-100 placeholder-zinc-500 px-3.5 py-2.5 rounded-xl text-xs outline-none transition disabled:opacity-50"
            />
            <button
              onClick={() => void handleSendText()}
              disabled={sending || !textInput.trim()}
              className="bg-rose-600 hover:bg-rose-500 text-white p-2.5 rounded-xl transition shadow-md shadow-rose-900/30 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Control Bar */}
      <footer className="relative z-10 max-w-7xl mx-auto w-full px-6 py-6 flex items-center justify-center gap-6">
        <button
          onClick={() => {
            sfx.playClick();
            setMicEnabled(!micEnabled);
          }}
          className={`p-4 rounded-2xl border transition shadow-xl ${
            micEnabled
              ? 'bg-zinc-900 border-zinc-700 text-white hover:bg-zinc-800'
              : 'bg-rose-600 border-rose-500 text-white'
          }`}
          title={micEnabled ? 'Mute Microphone' : 'Unmute Microphone'}
        >
          {micEnabled ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
        </button>

        <button
          onClick={() => {
            sfx.playClick();
            setVideoEnabled(!videoEnabled);
          }}
          className={`p-4 rounded-2xl border transition shadow-xl ${
            videoEnabled
              ? 'bg-zinc-900 border-zinc-700 text-white hover:bg-zinc-800'
              : 'bg-rose-600 border-rose-500 text-white'
          }`}
          title={videoEnabled ? 'Disable Webcam' : 'Enable Webcam'}
        >
          {videoEnabled ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
        </button>
      </footer>
    </div>
  );
}
