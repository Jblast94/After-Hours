'use client';

import { useState, useEffect } from 'react';
import { JournalEntry, CharacterCard } from '@/lib/types';
import { loadSavedJournalEntries, saveJournalEntry } from '@/lib/storage';
import { sfx } from '@/lib/sfx';
import { X, Sparkles, BookOpen } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  transcript: { sender: string; text: string }[];
  character: CharacterCard;
}

export function TranscriptJournalDrawer({ isOpen, onClose, transcript, character }: Props) {
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void loadSavedJournalEntries(character.id)
      .then((saved) => {
        if (cancelled || saved.length === 0) return;
        setJournal((prev) => {
          const existingIds = new Set(prev.map((j) => j.id));
          const merged = [...prev, ...saved.filter((s) => !existingIds.has(s.id))];
          return merged.sort((a, b) => b.timestamp - a.timestamp);
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, character.id]);

  if (!isOpen) return null;

  const handleGenerateJournal = async () => {
    sfx.playClick();
    setLoading(true);
    try {
      const res = await fetch('/api/recap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, characterName: character.name })
      });
      const data = await res.json();
      const newEntry: JournalEntry = {
        id: 'journal-' + Date.now(),
        timestamp: Date.now(),
        title: data.title || 'Dramatic Encounter',
        summary: data.summary || 'An intense session of dialogue and unspoken tension.',
        characterId: character.id,
        sceneTitle: 'Current Stage'
      };
      setJournal(prev => [newEntry, ...prev]);
      void saveJournalEntry(newEntry, character.name, transcript).catch(() => {});
      sfx.playChime();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
      <div className="relative w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-white">Session Journal & Transcript</h3>
              <p className="text-xs text-zinc-400">Review dialogue history or synthesize AI journal entries</p>
            </div>
          </div>
          <button onClick={() => { sfx.playClick(); onClose(); }} className="text-zinc-400 hover:text-white transition">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto space-y-6 my-6 pr-2">
          {/* AI Journal Entries Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Synthesized Journal Entries</h4>
              <button
                onClick={handleGenerateJournal}
                disabled={loading || transcript.length === 0}
                className="flex items-center gap-2 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-lg shadow-rose-900/30 transition disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loading ? 'Synthesizing...' : 'Generate Journal Recap'}</span>
              </button>
            </div>

            {journal.length === 0 ? (
              <p className="text-xs text-zinc-500 italic bg-zinc-950/40 p-4 rounded-2xl border border-zinc-800/80">No journal entries synthesized yet. Click generate after some conversation.</p>
            ) : (
              journal.map(j => (
                <div key={j.id} className="bg-zinc-950/80 border border-zinc-800 p-5 rounded-2xl space-y-2 shadow-md">
                  <div className="flex items-center justify-between">
                    <h5 className="font-bold text-white text-sm">{j.title}</h5>
                    <span className="text-[10px] text-zinc-500">{new Date(j.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">{j.summary}</p>
                </div>
              ))
            )}
          </div>

          {/* Raw Transcript Section */}
          <div className="space-y-4 pt-4 border-t border-zinc-800">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Live Transcript Log</h4>
            <div className="space-y-3 bg-zinc-950/50 p-4 rounded-2xl border border-zinc-800/80 max-h-64 overflow-y-auto">
              {transcript.length === 0 ? (
                <p className="text-xs text-zinc-500 italic">No dialogue recorded yet.</p>
              ) : (
                transcript.map((t, idx) => (
                  <div key={idx} className="text-xs leading-relaxed">
                    <span className="font-bold text-rose-400 mr-2">{t.sender}:</span>
                    <span className="text-zinc-300">{t.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
