'use client';

import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { BookOpen, Command, MessageSquare, Plus, Send, X } from 'lucide-react';
import { sfx } from '@/lib/sfx';
import type { ActiveDrawer, Campaign, DialogueMessage } from '@/lib/types';

interface TranscriptJournalDrawerProps {
  activeDrawer: ActiveDrawer;
  campaign: Campaign;
  activeCharacterName: string;
  messages: DialogueMessage[];
  sendingText: boolean;
  onClose: () => void;
  onSwitchTab: (drawer: 'transcript' | 'journal' | 'commands') => void;
  onSendTextTurn: (text: string) => Promise<void>;
  onAddJournalEntry: (text: string) => void;
}

const VOICE_COMMAND_EXAMPLES = [
  {
    category: 'Scene & Atmosphere',
    spoken: 'Move us to the rooftop terrace at sunset.',
    effect: 'Shifts the live backdrop, location, time of day, and ambient mood.',
  },
  {
    category: 'Scene & Atmosphere',
    spoken: 'Take us back to the late-night loft studio.',
    effect: 'Transitions the scene immediately with soft audio feedback.',
  },
  {
    category: 'Cast & Switching',
    spoken: 'Bring Marcus Chen into the conversation.',
    effect: 'Switches the active character portrait and live voice persona.',
  },
  {
    category: 'Story Journal',
    spoken: 'Note in my journal that Elena never sent the letter.',
    effect: 'Logs a timestamped story beat into your persistent Story Journal.',
  },
  {
    category: 'Interface Navigation',
    spoken: 'Open my character vault.',
    effect: 'Opens the cast roster and PNG V2 / JSON card importer hands-free.',
  },
  {
    category: 'Interface Navigation',
    spoken: 'Open my backup drawer.',
    effect: 'Opens Cloud Sync and Google Drive backup tools.',
  },
];

export function TranscriptJournalDrawer({
  activeDrawer,
  campaign,
  activeCharacterName,
  messages,
  sendingText,
  onClose,
  onSwitchTab,
  onSendTextTurn,
  onAddJournalEntry,
}: TranscriptJournalDrawerProps) {
  const [textInput, setTextInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const isVisible =
    activeDrawer === 'transcript' ||
    activeDrawer === 'journal' ||
    activeDrawer === 'commands';

  useEffect(() => {
    if (activeDrawer === 'transcript') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeDrawer, messages.length]);

  if (!isVisible) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || sendingText) return;
    setTextInput('');
    await onSendTextTurn(trimmed);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    setNoteInput('');
    sfx.playCommandConfirm();
    onAddJournalEntry(trimmed);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/55">
      <div
        className="w-full max-w-lg h-full bg-[#14161C] border-l border-white/10 flex flex-col shadow-2xl"
        role="dialog"
        aria-label="Story Dialogue and Journal"
      >
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#F4F1EA] truncate">
              {campaign.title}
            </h2>
            <p className="text-xs text-[#A1A4AE] truncate">
              {campaign.protagonistName} · {campaign.sceneTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="p-2 rounded-lg text-[#A1A4AE] hover:text-[#F4F1EA] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Control */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0E0F12] border border-white/10">
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                onSwitchTab('transcript');
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeDrawer === 'transcript'
                  ? 'bg-[#22252F] text-[#F4F1EA]'
                  : 'text-[#A1A4AE] hover:text-[#F4F1EA]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Dialogue</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                onSwitchTab('journal');
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeDrawer === 'journal'
                  ? 'bg-[#22252F] text-[#F4F1EA]'
                  : 'text-[#A1A4AE] hover:text-[#F4F1EA]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Journal ({campaign.journal.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                onSwitchTab('commands');
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeDrawer === 'commands'
                  ? 'bg-[#22252F] text-[#F4F1EA]'
                  : 'text-[#A1A4AE] hover:text-[#F4F1EA]'
              }`}
            >
              <Command className="w-3.5 h-3.5" />
              <span>Commands</span>
            </button>
          </div>
        </div>

        {/* Dialogue Thread */}
        {activeDrawer === 'transcript' && (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {messages.length === 0 ? (
                <p className="text-sm text-[#A1A4AE]">
                  Your dialogue history with {activeCharacterName} will appear here whether you speak live or type below.
                </p>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.speaker === 'user'
                        ? 'items-end'
                        : msg.speaker === 'director'
                          ? 'items-center'
                          : 'items-start'
                    }`}
                  >
                    {msg.speaker !== 'director' && (
                      <div className="text-[11px] text-[#A1A4AE] mb-1 flex items-center gap-1.5">
                        <span>{msg.speakerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{msg.modality}</span>
                      </div>
                    )}
                    <div
                      className={
                        msg.speaker === 'director'
                          ? 'px-3 py-1.5 text-xs text-[#D98A3C] text-center'
                          : msg.speaker === 'user'
                            ? 'max-w-[88%] px-4 py-3 rounded-lg bg-[#D98A3C]/15 border border-[#D98A3C]/35 text-sm text-[#F4F1EA] leading-relaxed'
                            : 'max-w-[88%] px-4 py-3 rounded-lg bg-[#181A20] border border-white/10 text-sm text-[#E6E3DC] leading-relaxed'
                      }
                    >
                      <div className="prose prose-invert prose-sm max-w-none">
                        <Markdown>{msg.content}</Markdown>
                      </div>
                    </div>
                  </div>
                ))
              )}
              {sendingText && (
                <div className="text-xs text-[#A1A4AE]">
                  {activeCharacterName} is responding...
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="px-6 py-4 border-t border-white/10 bg-[#101217] flex items-center gap-2"
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={`Reply to ${activeCharacterName}...`}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#181A20] border border-white/12 text-sm text-[#F4F1EA] placeholder:text-[#6E7280] focus:outline-none focus:border-[#D98A3C]"
              />
              <button
                type="submit"
                disabled={sendingText || !textInput.trim()}
                aria-label="Send message"
                className="p-2.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] hover:bg-[#E59B50] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}

        {/* Story Journal */}
        {activeDrawer === 'journal' && (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div className="p-4 rounded-xl bg-[#181A20] border border-white/10 space-y-2">
                <div className="text-xs font-medium text-[#A1A4AE]">Relationship Standing</div>
                <div className="grid grid-cols-3 gap-3 pt-1">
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
              </div>

              <div className="space-y-3">
                <div className="text-xs font-medium text-[#A1A4AE]">Logged Story Beats</div>
                {campaign.journal.length === 0 ? (
                  <p className="text-sm text-[#A1A4AE]">
                    No beats logged yet. Say &ldquo;note that in my journal&rdquo; aloud or add one below.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {[...campaign.journal].reverse().map((entry) => (
                      <li
                        key={entry.id}
                        className="p-3.5 rounded-lg bg-[#181A20] border border-white/10 space-y-1"
                      >
                        <p className="text-sm text-[#F4F1EA] leading-relaxed">{entry.text}</p>
                        <div className="text-[11px] font-mono text-[#7C808D]">
                          {new Date(entry.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <form
              onSubmit={handleAddNote}
              className="px-6 py-4 border-t border-white/10 bg-[#101217] flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={280}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Add a personal story note..."
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#181A20] border border-white/12 text-sm text-[#F4F1EA] placeholder:text-[#6E7280] focus:outline-none focus:border-[#D98A3C]"
              />
              <button
                type="submit"
                disabled={!noteInput.trim()}
                aria-label="Add journal entry"
                className="p-2.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] hover:bg-[#E59B50] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          </>
        )}

        {/* Voice Command Guide */}
        {activeDrawer === 'commands' && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <p className="text-xs text-[#A1A4AE] leading-relaxed">
              Speak naturally while Live Voice is active—or click any example below to test it right away in text mode.
            </p>
            <div className="space-y-3">
              {VOICE_COMMAND_EXAMPLES.map((cmd) => (
                <button
                  key={cmd.spoken}
                  type="button"
                  onClick={() => {
                    sfx.playTap();
                    onSwitchTab('transcript');
                    void onSendTextTurn(cmd.spoken);
                  }}
                  className="w-full text-left p-4 rounded-xl bg-[#181A20] border border-white/10 hover:border-[#D98A3C]/50 transition-colors cursor-pointer space-y-1.5"
                >
                  <div className="text-[11px] font-medium text-[#D98A3C]">{cmd.category}</div>
                  <div className="text-sm font-medium text-[#F4F1EA]">
                    &ldquo;{cmd.spoken}&rdquo;
                  </div>
                  <p className="text-xs text-[#A1A4AE]">{cmd.effect}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
