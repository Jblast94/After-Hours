'use client';

import { useState, useRef, useEffect } from 'react';
import { CharacterCard, GameScene } from '@/lib/types';
import { PRESET_SCENES } from '@/lib/presets';
import { sfx } from '@/lib/sfx';
import { Sparkles, ArrowLeft, Send, CheckCircle2, User } from 'lucide-react';
import defaultPortrait from '@/src/assets/images/portrait_elena_vance_1795948640089.jpg';

interface Props {
  onBack: () => void;
  onCharacterCreated: (char: CharacterCard, scene: GameScene) => void;
}

export function StoryArchitectView({ onBack, onCharacterCreated }: Props) {
  const [messages, setMessages] = useState<{ sender: 'architect' | 'user'; text: string }[]>([
    {
      sender: 'architect',
      text: 'Greetings, Creator. I am your Story Architect. What kind of contemporary drama or slice-of-life scenario shall we build today? Tell me about the character you wish to bring to life.'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedCard, setGeneratedCard] = useState<CharacterCard | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    sfx.playClick();
    const userText = input.trim();
    setInput('');
    setError(null);
    const newMsgs = [...messages, { sender: 'user' as const, text: userText }];
    setMessages(newMsgs);
    setLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: newMsgs, userMessage: userText })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Story Architect request failed.');
      }
      const reply = data.reply || 'Let us refine this further.';
      setMessages([...newMsgs, { sender: 'architect', text: reply }]);
      sfx.playChime();

      // Check if architect generated a character summary
      if (reply.toLowerCase().includes('name:') && reply.toLowerCase().includes('tagline:')) {
        const nameMatch = reply.match(/Name:\s*([^\n]+)/i);
        const taglineMatch = reply.match(/Tagline:\s*([^\n]+)/i);
        const descMatch = reply.match(/(?:Description|Persona):\s*([^\n]+)/i);
        const personalityMatch = reply.match(/Personality:\s*([^\n]+)/i);
        const scenarioMatch = reply.match(/Scenario:\s*([^\n]+)/i);
        const firstMsgMatch = reply.match(/First Message:\s*([^\n]+)/i);
        const voiceMatch = reply.match(/Voice Name:\s*([A-Za-z]+)/i);

        const clean = (val?: string) => (val ? val.replace(/^\*\*|\*\*$/g, '').trim() : '');

        const newChar: CharacterCard = {
          id: 'custom-' + Math.random().toString(36).substring(2, 9),
          name: clean(nameMatch?.[1]) || 'Custom Character',
          tagline: clean(taglineMatch?.[1]) || 'Architectural Creation',
          description: clean(descMatch?.[1]) || 'A complex persona crafted by the Story Architect.',
          personality: clean(personalityMatch?.[1]) || 'Nuanced, realistic, highly responsive.',
          firstMessage: clean(firstMsgMatch?.[1]) || 'I have been waiting for this moment. Let us see where this leads.',
          scenario: clean(scenarioMatch?.[1]) || 'An intimate dramatic encounter.',
          avatarUrl: defaultPortrait.src,
          voiceName: clean(voiceMatch?.[1]) || 'Aoede',
          relationship: 50,
          tags: ['Custom', 'Architect']
        };
        setGeneratedCard(newChar);
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Unable to reach Story Architect.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between film-grain">
      {/* Header */}
      <header className="max-w-4xl mx-auto w-full px-6 py-6 flex items-center justify-between border-b border-zinc-900">
        <button
          onClick={() => { sfx.playClick(); onBack(); }}
          className="flex items-center gap-2 text-sm text-zinc-400 hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Title</span>
        </button>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm">Story Architect Studio</span>
        </div>
      </header>

      {/* Chat Area */}
      <main className="max-w-3xl mx-auto w-full px-6 py-8 flex-1 overflow-y-auto space-y-6">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-4 ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.sender === 'architect' && (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-600 to-indigo-600 flex items-center justify-center shrink-0 shadow-lg shadow-rose-900/30">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
            )}
            <div className={`max-w-xl p-4 rounded-2xl text-sm leading-relaxed ${
              m.sender === 'user'
                ? 'bg-rose-600 text-white rounded-br-sm'
                : 'bg-zinc-900/90 border border-zinc-800 text-zinc-200 rounded-bl-sm backdrop-blur-md shadow-lg'
            }`}>
              {m.text}
            </div>
            {m.sender === 'user' && (
              <div className="w-9 h-9 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-zinc-300" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex gap-4 items-center">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-600 to-indigo-600 flex items-center justify-center animate-pulse">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="bg-zinc-900 border border-zinc-800 px-4 py-3 rounded-2xl text-xs text-zinc-400">
              Architect is weaving the narrative...
            </div>
          </div>
        )}
        <div ref={scrollRef} />
      </main>

      {/* Generated Card Action Banner */}
      {generatedCard && (
        <div className="max-w-3xl mx-auto w-full px-6 mb-4">
          <div className="bg-zinc-900/90 border border-emerald-500/40 p-4 rounded-2xl flex items-center justify-between backdrop-blur-md shadow-2xl">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
              <div>
                <h4 className="font-bold text-white text-sm">Character Ready: {generatedCard.name}</h4>
                <p className="text-xs text-zinc-400">{generatedCard.tagline}</p>
              </div>
            </div>
            <button
              onClick={() => { sfx.playChime(); onCharacterCreated(generatedCard, PRESET_SCENES[0]); }}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl text-xs font-semibold shadow-lg shadow-emerald-900/30 transition"
            >
              Launch Live Stage
            </button>
          </div>
        </div>
      )}

      {/* Input Footer */}
      <footer className="max-w-3xl mx-auto w-full px-6 py-4 border-t border-zinc-900 bg-zinc-950/80 backdrop-blur-md">
        {error && (
          <p className="text-xs text-rose-400 mb-2">{error}</p>
        )}
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Describe character background, relationship tension, setting..."
            className="flex-1 bg-zinc-900 border border-zinc-800 focus:border-rose-500 text-zinc-100 placeholder-zinc-500 px-4 py-3 rounded-xl text-sm outline-none transition"
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white p-3 rounded-xl transition disabled:opacity-50 shadow-lg shadow-rose-900/30"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
