export type VoiceName = 'Kore' | 'Charon' | 'Zephyr' | 'Puck' | 'Fenrir';

export type TimeOfDay = 'morning' | 'afternoon' | 'dusk' | 'night' | 'late_night';

export type GamePhase = 'TITLE_MENU' | 'ASSISTANT_SETUP' | 'PLAYING' | 'PAUSED';

export type ActiveDrawer =
  | 'none'
  | 'transcript'
  | 'vault'
  | 'journal'
  | 'backup'
  | 'commands';

export type ChatModelMode = 'hydrogen' | 'neon';

export const ALLOWED_VOICES: VoiceName[] = ['Kore', 'Charon', 'Zephyr', 'Puck', 'Fenrir'];

export const ALLOWED_TIMES_OF_DAY: TimeOfDay[] = [
  'morning',
  'afternoon',
  'dusk',
  'night',
  'late_night',
];

export const FIELD_LIMITS = {
  ID: 128,
  DISPLAY_NAME: 100,
  CHAR_NAME: 80,
  TAGLINE: 160,
  ROLE: 100,
  PERSONALITY: 1200,
  DESCRIPTION: 2400,
  SCENARIO: 1600,
  FIRST_MESSAGE: 1200,
  SYSTEM_PROMPT: 2400,
  AVATAR_URL: 250000,
  TAG_MAX_ITEMS: 8,
  TAG_MAX_LEN: 40,
  TITLE: 120,
  PROTAGONIST_NAME: 80,
  PROTAGONIST_ROLE: 140,
  PROTAGONIST_PREMISE: 1200,
  SCENE_ID: 80,
  SCENE_TITLE: 120,
  SCENE_LOCATION: 160,
  SCENE_MOOD: 120,
  SUMMARY: 2000,
  JOURNAL_MAX_ITEMS: 40,
  JOURNAL_TEXT: 300,
  MESSAGE_CONTENT: 4000,
} as const;

export interface CharacterCard {
  id: string;
  ownerId: string;
  name: string;
  tagline: string;
  role: string;
  personality: string;
  description: string;
  scenario: string;
  firstMessage: string;
  systemPrompt: string;
  voiceName: VoiceName;
  avatarUrl: string;
  sourceFormat: 'preconfigured' | 'png_v2' | 'json' | 'custom';
  tags: string[];
  driveFileId?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface JournalEntry {
  id: string;
  text: string;
  createdAt: string;
}

export interface Campaign {
  id: string;
  ownerId: string;
  title: string;
  status: 'active' | 'archived';
  protagonistName: string;
  protagonistRole: string;
  protagonistPremise: string;
  activeCharacterId: string;
  sceneId: string;
  sceneTitle: string;
  sceneLocation: string;
  sceneTimeOfDay: TimeOfDay;
  sceneMood: string;
  trust: number;
  warmth: number;
  tension: number;
  summary: string;
  journal: JournalEntry[];
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface DialogueMessage {
  id: string;
  ownerId: string;
  campaignId: string;
  speaker: 'user' | 'character' | 'director';
  speakerName: string;
  characterId: string;
  modality: 'voice' | 'text' | 'command';
  content: string;
  createdAtIso: string;
}

export interface ScenePreset {
  id: string;
  title: string;
  location: string;
  timeOfDay: TimeOfDay;
  mood: string;
  atmosphereNote: string;
  worldPrompt: string;
}

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, FIELD_LIMITS.ID);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

export function truncateStr(value: string | undefined | null, maxLen: number): string {
  if (!value) return '';
  return value.trim().slice(0, maxLen);
}

export function clampGauge(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function normalizeVoice(voice: string | undefined): VoiceName {
  if (voice && (ALLOWED_VOICES as string[]).includes(voice)) {
    return voice as VoiceName;
  }
  return 'Kore';
}

export function normalizeTimeOfDay(tod: string | undefined): TimeOfDay {
  if (tod && (ALLOWED_TIMES_OF_DAY as string[]).includes(tod)) {
    return tod as TimeOfDay;
  }
  return 'dusk';
}
