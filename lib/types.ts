export type VoiceName = 'Kore' | 'Charon' | 'Zephyr' | 'Puck' | 'Fenrir';

export type TimeOfDay = 'morning' | 'afternoon' | 'dusk' | 'night' | 'late_night';

export type GamePhase = 'TITLE_MENU' | 'ASSISTANT_SETUP' | 'PLAYING' | 'PAUSED';

export type CharacterSourceFormat = 'preconfigured' | 'png_v2' | 'json' | 'custom';

export type ActiveDrawer = 'none' | 'transcript' | 'vault' | 'journal' | 'backup' | 'commands';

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
  /** Either a built-in preset asset key ("preset:elena"), a data URL thumbnail, or empty string */
  avatarUrl: string;
  sourceFormat: CharacterSourceFormat;
  tags: string[];
  driveFileId?: string;
}

export interface ScenePreset {
  id: string;
  title: string;
  location: string;
  timeOfDay: TimeOfDay;
  mood: string;
  ambientPrompt: string;
  backdropKey: 'cafe_dusk' | 'studio_night' | 'rooftop_golden';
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

export interface UserProfile {
  userId: string;
  displayName: string;
  preferredVoice: VoiceName;
  driveFolderId?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
}

/** Verbatim length limits synchronized with firebase-blueprint.json & firestore.rules */
export const FIELD_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]{1,128}$/,
  DISPLAY_NAME: 100,
  CHAR_NAME: 80,
  CHAR_TAGLINE: 160,
  CHAR_ROLE: 100,
  CHAR_PERSONALITY: 1200,
  CHAR_DESCRIPTION: 2400,
  CHAR_SCENARIO: 1600,
  CHAR_FIRST_MESSAGE: 1200,
  CHAR_SYSTEM_PROMPT: 2400,
  CHAR_AVATAR_URL: 250000,
  CHAR_MAX_TAGS: 8,
  CHAR_TAG_LENGTH: 40,
  CAMPAIGN_TITLE: 120,
  PROTAGONIST_NAME: 80,
  PROTAGONIST_ROLE: 140,
  PROTAGONIST_PREMISE: 1200,
  SCENE_TITLE: 120,
  SCENE_LOCATION: 160,
  SCENE_MOOD: 120,
  SUMMARY: 2000,
  JOURNAL_MAX_ITEMS: 40,
  JOURNAL_TEXT: 300,
  MESSAGE_CONTENT: 4000,
} as const;

export const VALID_VOICES: VoiceName[] = ['Kore', 'Charon', 'Zephyr', 'Puck', 'Fenrir'];

export const VALID_TIMES_OF_DAY: TimeOfDay[] = [
  'morning',
  'afternoon',
  'dusk',
  'night',
  'late_night',
];

export function sanitizeId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 1) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

export function clampGauge(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function truncateStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}
