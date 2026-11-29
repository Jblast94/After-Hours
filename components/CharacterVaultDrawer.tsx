'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import {
  Check,
  Download,
  FileJson,
  HardDriveUpload,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { resolveCharacterPortrait } from '@/lib/media-assets';
import {
  buildCharacterCardV2Json,
  exportCharacterAsPngV2,
  parseUploadedCharacterFile,
} from '@/lib/card-codec';
import { sfx } from '@/lib/sfx';
import {
  FIELD_LIMITS,
  VALID_VOICES,
  sanitizeId,
  truncateStr,
  type CharacterCard,
  type VoiceName,
} from '@/lib/types';

interface CharacterVaultDrawerProps {
  open: boolean;
  roster: CharacterCard[];
  activeCharacterId: string;
  ownerId: string;
  driveConnected: boolean;
  onClose: () => void;
  onSelectCharacter: (character: CharacterCard) => void;
  onSaveCharacter: (character: CharacterCard, rawFileBlob?: Blob) => Promise<void>;
  onDeleteCharacter: (characterId: string) => Promise<void>;
  onBackupCharacterToDrive: (character: CharacterCard) => Promise<void>;
}

const EMPTY_DRAFT = (ownerId: string): CharacterCard => ({
  id: sanitizeId(`char_custom_${Date.now()}`, 'char'),
  ownerId,
  name: '',
  tagline: '',
  role: '',
  personality: '',
  description: '',
  scenario: '',
  firstMessage: '',
  systemPrompt:
    'Portray this character as a grounded, realistic adult in contemporary drama. Keep dialogue natural and concise.',
  voiceName: 'Kore',
  avatarUrl: '',
  sourceFormat: 'custom',
  tags: ['Contemporary'],
});

export function CharacterVaultDrawer({
  open,
  roster,
  activeCharacterId,
  ownerId,
  driveConnected,
  onClose,
  onSelectCharacter,
  onSaveCharacter,
  onDeleteCharacter,
  onBackupCharacterToDrive,
}: CharacterVaultDrawerProps) {
  const [tab, setTab] = useState<'roster' | 'import' | 'create'>('roster');
  const [draft, setDraft] = useState<CharacterCard>(() => EMPTY_DRAFT(ownerId));
  const [pendingBlob, setPendingBlob] = useState<Blob | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleFileImport = async (file: File) => {
    setBusy(true);
    setStatusNote(null);
    try {
      const { character, rawFileBlob } = await parseUploadedCharacterFile(file, ownerId);
      setPendingBlob(rawFileBlob);

      // Optional fast voice/tag enrichment using gemini-3.1-flash-lite
      try {
        const res = await fetch('/api/recap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'analyze_card', character }),
        });
        if (res.ok) {
          const suggestions = (await res.json()) as {
            voiceName?: string;
            tagline?: string;
            tags?: string[];
          };
          if (
            suggestions.voiceName &&
            VALID_VOICES.includes(suggestions.voiceName as VoiceName)
          ) {
            character.voiceName = suggestions.voiceName as VoiceName;
          }
          if (!character.tagline && suggestions.tagline) {
            character.tagline = truncateStr(suggestions.tagline, FIELD_LIMITS.CHAR_TAGLINE);
          }
          if (Array.isArray(suggestions.tags) && suggestions.tags.length > 0) {
            character.tags = suggestions.tags.slice(0, FIELD_LIMITS.CHAR_MAX_TAGS);
          }
        }
      } catch {
        // Non-blocking enrichment
      }

      setDraft(character);
      setTab('create');
      sfx.playCardImport();
      setStatusNote(`Loaded "${character.name}" from ${file.name}. Review and save below.`);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Unable to parse character card file.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      setStatusNote('Please enter a character name.');
      return;
    }
    setBusy(true);
    setStatusNote(null);
    try {
      await onSaveCharacter(draft, pendingBlob);
      sfx.playCardImport();
      setPendingBlob(undefined);
      setDraft(EMPTY_DRAFT(ownerId));
      setTab('roster');
      setStatusNote(`Saved ${draft.name} to your character roster.`);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Failed to save character.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJson = (char: CharacterCard) => {
    const json = JSON.stringify(buildCharacterCardV2Json(char), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${char.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_v2.json`;
    a.click();
    URL.revokeObjectURL(url);
    sfx.playTap();
  };

  const handleDownloadPngV2 = async (char: CharacterCard) => {
    setBusy(true);
    try {
      const resolved = resolveCharacterPortrait(char.avatarUrl);
      const src =
        typeof resolved === 'string'
          ? resolved
          : resolved && typeof resolved === 'object' && 'src' in resolved
            ? resolved.src
            : null;
      const blob = await exportCharacterAsPngV2(char, src);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${char.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_card.png`;
      a.click();
      URL.revokeObjectURL(url);
      sfx.playTap();
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'PNG export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/55">
      <div
        className="w-full max-w-xl h-full bg-[#14161C] border-l border-white/10 flex flex-col shadow-2xl"
        role="dialog"
        aria-label="Character Vault"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4F1EA]">
              Character Vault
            </h2>
            <p className="text-xs text-[#A1A4AE]">
              Switch cast members or import standard PNG V2 and JSON character cards.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close character vault"
            className="p-2 rounded-lg text-[#A1A4AE] hover:text-[#F4F1EA] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Control Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0E0F12] border border-white/10">
            {[
              { id: 'roster' as const, label: `Roster (${roster.length})` },
              { id: 'import' as const, label: 'Import Card' },
              { id: 'create' as const, label: 'Editor' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  sfx.playTap();
                  setTab(item.id);
                }}
                className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-[#22252F] text-[#F4F1EA]'
                    : 'text-[#A1A4AE] hover:text-[#F4F1EA]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {statusNote && (
          <div className="mx-6 mt-3 px-3.5 py-2 rounded-lg bg-[#1E212B] border border-[#D98A3C]/35 text-xs text-[#F4F1EA] flex items-center justify-between gap-2">
            <span>{statusNote}</span>
            <button
              type="button"
              onClick={() => setStatusNote(null)}
              className="text-[#A1A4AE] hover:text-[#F4F1EA] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'roster' && (
            <div className="space-y-4">
              {roster.map((char) => {
                const isActive = char.id === activeCharacterId;
                const portrait = resolveCharacterPortrait(char.avatarUrl);
                return (
                  <div
                    key={char.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-[#1C1F28] border-[#D98A3C]/60'
                        : 'bg-[#181A20] border-white/10'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <div className="relative w-16 h-20 rounded-lg overflow-hidden shrink-0 bg-[#0E0F12] flex items-center justify-center">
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
                              sizes="64px"
                              referrerPolicy="no-referrer"
                              className="object-cover"
                            />
                          )
                        ) : (
                          <span className="font-display text-xl text-[#D98A3C]">
                            {char.name.slice(0, 1)}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-base font-semibold text-[#F4F1EA] truncate">
                            {char.name}
                          </h3>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D98A3C] shrink-0">
                              <Check className="w-3.5 h-3.5" />
                              In Scene
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-[#A1A4AE] flex flex-wrap items-center gap-x-2">
                          <span>{char.role}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{char.voiceName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{char.sourceFormat.replace('_', ' ')}</span>
                        </div>

                        <p className="text-xs text-[#D5D2CA] leading-relaxed line-clamp-2 pt-0.5">
                          {char.tagline || char.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/8 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              sfx.playCommandConfirm();
                              onSelectCharacter(char);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-xs font-semibold hover:bg-[#E59B50] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Bring into Scene
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setDraft({ ...char });
                            setPendingBlob(undefined);
                            setTab('create');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#0E0F12] border border-white/12 text-xs text-[#E6E3DC] hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDownloadPngV2(char)}
                          title="Export portable PNG V2 card"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0E0F12] border border-white/10 text-xs text-[#A1A4AE] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PNG</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadJson(char)}
                          title="Export V2 JSON sheet"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0E0F12] border border-white/10 text-xs text-[#A1A4AE] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <FileJson className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </button>

                        {driveConnected && (
                          <button
                            type="button"
                            onClick={() => void onBackupCharacterToDrive(char)}
                            title="Back up full-resolution PNG card to Google Drive"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0E0F12] border border-white/10 text-xs text-[#D98A3C] hover:border-[#D98A3C]/50 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <HardDriveUpload className="w-3.5 h-3.5" />
                            <span>Drive</span>
                          </button>
                        )}

                        {char.sourceFormat !== 'preconfigured' && (
                          <button
                            type="button"
                            onClick={() => void onDeleteCharacter(char.id)}
                            aria-label={`Delete ${char.name}`}
                            className="p-1.5 rounded-lg text-[#A1A4AE] hover:text-[#C85A5A] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-6">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFileImport(file);
                }}
                className={`p-8 rounded-xl border border-dashed text-center space-y-4 transition-colors ${
                  dragActive
                    ? 'border-[#D98A3C] bg-[#D98A3C]/10'
                    : 'border-white/20 bg-[#181A20]'
                }`}
              >
                <div className="mx-auto w-12 h-12 rounded-xl bg-[#0E0F12] border border-white/10 flex items-center justify-center text-[#D98A3C]">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-base font-semibold text-[#F4F1EA]">
                    Drop a PNG V2 Card or JSON Sheet
                  </h3>
                  <p className="text-xs text-[#A1A4AE] max-w-sm mx-auto leading-relaxed">
                    Reads embedded V2/V1 binary metadata (`chara` chunk) and portrait imagery directly in your browser, or imports standard JSON character cards.
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.json,image/png,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileImport(file);
                    e.target.value = '';
                  }}
                />

                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-xs font-semibold hover:bg-[#E59B50] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>{busy ? 'Reading Card...' : 'Choose File'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDraft(EMPTY_DRAFT(ownerId));
                      setPendingBlob(undefined);
                      setTab('create');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0E0F12] border border-white/12 text-xs font-medium text-[#F4F1EA] hover:border-white/25 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create from Scratch</span>
                  </button>
                </div>
              </div>

              <div className="text-xs text-[#A1A4AE] space-y-2 leading-relaxed">
                <p className="font-medium text-[#E6E3DC]">Supported Formats</p>
                <p>
                  Standard SillyTavern / Character Card Spec V2 PNG files (portrait + embedded base64 JSON metadata), plain portrait PNGs, and V1/V2 JSON files. Portraits are compressed automatically for fast Firestore sync, while full-resolution PNG cards can be archived directly to Google Drive.
                </p>
              </div>
            </div>
          )}

          {tab === 'create' && (
            <form onSubmit={handleSaveDraft} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[#A1A4AE]">Name</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.CHAR_NAME}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. Claire Sato"
                    className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[#A1A4AE]">Live Voice</span>
                  <select
                    value={draft.voiceName}
                    onChange={(e) =>
                      setDraft({ ...draft, voiceName: e.target.value as VoiceName })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                  >
                    {VALID_VOICES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[#A1A4AE]">Role / Occupation</span>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.CHAR_ROLE}
                    value={draft.role}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                    placeholder="Independent architect"
                    className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[#A1A4AE]">Short Tagline</span>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.CHAR_TAGLINE}
                    value={draft.tagline}
                    onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                    placeholder="Quietly rethinking her next move"
                    className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-[#A1A4AE]">Personality &amp; Temperament</span>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.CHAR_PERSONALITY}
                  value={draft.personality}
                  onChange={(e) => setDraft({ ...draft, personality: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#A1A4AE]">Backstory &amp; Context</span>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.CHAR_DESCRIPTION}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#A1A4AE]">Opening Line</span>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.CHAR_FIRST_MESSAGE}
                  value={draft.firstMessage}
                  onChange={(e) => setDraft({ ...draft, firstMessage: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D98A3C]"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTab('roster')}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-[#A1A4AE] hover:text-[#F4F1EA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-xs font-semibold hover:bg-[#E59B50] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save Character'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
