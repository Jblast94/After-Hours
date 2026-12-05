'use client';

import { useState, useEffect } from 'react';
import { CharacterCard, GameScene } from '@/lib/types';
import { PRESET_CHARACTERS, PRESET_SCENES } from '@/lib/presets';
import { parseCharacterCardFile } from '@/lib/card-codec';
import { loadSavedCharacters, saveCharacterCard, deleteCharacterCard } from '@/lib/storage';
import { sfx } from '@/lib/sfx';
import { X, Upload, Users, Trash2, ArrowRight } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSelectCharacter: (char: CharacterCard, scene: GameScene) => void;
}

export function CharacterVaultDrawer({ isOpen, onClose, onSelectCharacter }: Props) {
  const [characters, setCharacters] = useState<CharacterCard[]>(PRESET_CHARACTERS);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void loadSavedCharacters()
      .then((saved) => {
        if (cancelled || saved.length === 0) return;
        const presetIds = new Set(PRESET_CHARACTERS.map((p) => p.id));
        const customOnly = saved.filter((c) => !presetIds.has(c.id));
        setCharacters([...customOnly, ...PRESET_CHARACTERS]);
      })
      .catch(() => {
        // Signed-out or offline: keep in-memory roster
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    sfx.playClick();
    setUploading(true);
    setError(null);

    try {
      const newChar = await parseCharacterCardFile(file);
      setCharacters((prev) => [newChar, ...prev]);
      void saveCharacterCard(newChar).catch(() => {});
      sfx.playChime();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    sfx.playClick();
    setCharacters((prev) => prev.filter((c) => c.id !== id));
    void deleteCharacterCard(id).catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
      <div className="relative w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-white">Character Vault & Card Import</h3>
              <p className="text-xs text-zinc-400">Import PNG V2 cards or JSON character profiles</p>
            </div>
          </div>
          <button onClick={() => { sfx.playClick(); onClose(); }} className="text-zinc-400 hover:text-white transition">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Upload Drop Zone */}
        <div className="my-6">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-zinc-700 hover:border-rose-500 rounded-2xl p-6 cursor-pointer bg-zinc-950/40 transition group">
            <Upload className="w-8 h-8 text-zinc-400 group-hover:text-rose-400 mb-2 transition" />
            <span className="text-sm font-medium text-zinc-200 group-hover:text-white">Drop V2 Character Card PNG or JSON here</span>
            <span className="text-xs text-zinc-500 mt-1">Supports TavernAI V2/V3 PNG metadata specs</span>
            <input type="file" accept=".png,.json" onChange={handleFileUpload} className="hidden" />
          </label>
          {uploading && <p className="text-xs text-rose-400 text-center mt-2">Decoding character card...</p>}
          {error && <p className="text-xs text-rose-500 text-center mt-2">{error}</p>}
        </div>

        {/* Character Grid */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Available Roster ({characters.length})</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {characters.map((char, idx) => {
              const scene = PRESET_SCENES[idx % PRESET_SCENES.length];
              const isCustom = char.id.startsWith('imported-') || char.id.startsWith('custom-');
              return (
                <div
                  key={char.id}
                  onClick={() => { sfx.playChime(); onClose(); onSelectCharacter(char, scene); }}
                  className="group relative bg-zinc-950/60 border border-zinc-800 hover:border-rose-500/50 rounded-2xl p-4 flex items-center gap-4 cursor-pointer transition transform hover:-translate-y-0.5 shadow-lg"
                >
                  <img src={char.avatarUrl} alt={char.name} className="w-16 h-16 rounded-xl object-cover border border-zinc-700 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <h5 className="font-bold text-white group-hover:text-rose-400 transition truncate">{char.name}</h5>
                      {isCustom && (
                        <button onClick={(e) => handleDelete(char.id, e)} className="text-zinc-500 hover:text-rose-400 transition p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 truncate mb-2">{char.tagline}</p>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full">{scene.title}</span>
                      <span className="text-[10px] text-rose-400 font-medium ml-auto flex items-center gap-1 group-hover:underline">Play <ArrowRight className="w-3 h-3" /></span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
