'use client';

import {
  FIELD_LIMITS,
  VALID_VOICES,
  sanitizeId,
  truncateStr,
  type CharacterCard,
  type VoiceName,
} from './types';

/**
 * Character Card Spec V2 / V1 PNG & JSON Codec
 * Reads and writes standard PNG `tEXt` chunks (`chara` key with base64 UTF-8 JSON)
 * as used by SillyTavern / Character Card V2, plus plain JSON sheets.
 */

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

interface RawCardPayload {
  spec?: string;
  spec_version?: string;
  data?: Record<string, unknown>;
  name?: string;
  description?: string;
  personality?: string;
  scenario?: string;
  first_mes?: string;
  firstMessage?: string;
  system_prompt?: string;
  systemPrompt?: string;
  creator_notes?: string;
  tagline?: string;
  role?: string;
  voiceName?: string;
  tags?: unknown;
  avatarUrl?: string;
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function isPngBuffer(buf: Uint8Array): boolean {
  if (buf.length < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

/** Extracts `chara` (or `ccv3`) base64 JSON payload from PNG tEXt chunks */
export function extractCharaFromPng(buffer: ArrayBuffer): RawCardPayload | null {
  const bytes = new Uint8Array(buffer);
  if (!isPngBuffer(bytes)) return null;

  const view = new DataView(buffer);
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) break;

    if (type === 'tEXt') {
      const chunkBytes = bytes.slice(dataStart, dataEnd);
      const nullIdx = chunkBytes.indexOf(0);
      if (nullIdx > 0) {
        const keyword = new TextDecoder('latin1').decode(chunkBytes.slice(0, nullIdx)).toLowerCase();
        if (keyword === 'chara' || keyword === 'ccv3') {
          const textVal = new TextDecoder('latin1').decode(chunkBytes.slice(nullIdx + 1));
          try {
            const jsonStr = decodeBase64Utf8(textVal);
            return JSON.parse(jsonStr) as RawCardPayload;
          } catch {
            // Try direct JSON if unencoded
            try {
              return JSON.parse(textVal) as RawCardPayload;
            } catch {
              return null;
            }
          }
        }
      }
    }

    if (type === 'IEND') break;
    offset = dataEnd + 4;
  }

  return null;
}

/** Compress any image File/Blob down to a Firestore-safe JPEG thumbnail (<= ~90KB) */
export async function compressImageToThumbnail(blob: Blob, maxWidth = 420): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        URL.revokeObjectURL(url);
        resolve(dataUrl.slice(0, FIELD_LIMITS.CHAR_AVATAR_URL));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode portrait image'));
    };
    img.src = url;
  });
}

function normalizeVoice(raw: unknown): VoiceName {
  if (typeof raw === 'string' && VALID_VOICES.includes(raw as VoiceName)) {
    return raw as VoiceName;
  }
  return 'Kore';
}

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['Imported'];
  const cleaned = raw
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, FIELD_LIMITS.CHAR_TAG_LENGTH))
    .slice(0, FIELD_LIMITS.CHAR_MAX_TAGS);
  return cleaned.length > 0 ? cleaned : ['Imported'];
}

export function normalizeRawCardToCharacter(
  raw: RawCardPayload,
  ownerId: string,
  sourceFormat: 'png_v2' | 'json',
  avatarUrl = ''
): CharacterCard {
  const src = (raw.data && typeof raw.data === 'object' ? raw.data : raw) as Record<string, unknown>;
  const name = truncateStr(String(src.name ?? raw.name ?? 'Unnamed Character'), FIELD_LIMITS.CHAR_NAME) || 'Unnamed Character';
  const description = truncateStr(String(src.description ?? raw.description ?? ''), FIELD_LIMITS.CHAR_DESCRIPTION);
  const personality = truncateStr(String(src.personality ?? raw.personality ?? ''), FIELD_LIMITS.CHAR_PERSONALITY);
  const scenario = truncateStr(String(src.scenario ?? raw.scenario ?? ''), FIELD_LIMITS.CHAR_SCENARIO);
  const firstMessage = truncateStr(
    String(src.first_mes ?? src.firstMessage ?? raw.first_mes ?? raw.firstMessage ?? ''),
    FIELD_LIMITS.CHAR_FIRST_MESSAGE
  );
  const systemPrompt = truncateStr(
    String(src.system_prompt ?? src.systemPrompt ?? raw.system_prompt ?? raw.systemPrompt ?? ''),
    FIELD_LIMITS.CHAR_SYSTEM_PROMPT
  );
  const tagline =
    truncateStr(
      String(src.tagline ?? src.creator_notes ?? raw.tagline ?? ''),
      FIELD_LIMITS.CHAR_TAGLINE
    ) || truncateStr(personality || description, FIELD_LIMITS.CHAR_TAGLINE) || 'Imported character card';
  const role = truncateStr(String(src.role ?? raw.role ?? 'Contemporary Character'), FIELD_LIMITS.CHAR_ROLE);

  return {
    id: sanitizeId(`char_${name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`, 'char'),
    ownerId,
    name,
    tagline,
    role,
    personality: personality || 'Realistic, nuanced, and emotionally grounded.',
    description: description || `${name} enters the scene with a story of their own.`,
    scenario: scenario || 'A candid late-evening encounter in the city.',
    firstMessage: firstMessage || `Hey. Didn't expect to run into you here tonight.`,
    systemPrompt:
      systemPrompt ||
      'Stay fully in character as a grounded contemporary person. Keep dialogue natural, realistic, and concise.',
    voiceName: normalizeVoice(src.voiceName ?? raw.voiceName),
    avatarUrl: truncateStr(avatarUrl || String(src.avatarUrl ?? ''), FIELD_LIMITS.CHAR_AVATAR_URL),
    sourceFormat,
    tags: normalizeTags(src.tags ?? raw.tags),
  };
}

/** Parses an uploaded .png (V2/V1 character card) or .json file into a CharacterCard + original Blob */
export async function parseUploadedCharacterFile(
  file: File,
  ownerId: string
): Promise<{ character: CharacterCard; rawFileBlob: Blob }> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json') || file.type === 'application/json') {
    const text = await file.text();
    const parsed = JSON.parse(text) as RawCardPayload;
    const character = normalizeRawCardToCharacter(parsed, ownerId, 'json');
    return { character, rawFileBlob: file };
  }

  if (lower.endsWith('.png') || file.type === 'image/png') {
    const buffer = await file.arrayBuffer();
    const payload = extractCharaFromPng(buffer);
    const thumbnail = await compressImageToThumbnail(file);
    if (!payload) {
      // Allow plain PNG portrait import with graceful scaffold if no V2 chunk is embedded
      const baseName = file.name.replace(/\.png$/i, '').replace(/[_-]+/g, ' ').trim() || 'New Character';
      const fallback = normalizeRawCardToCharacter(
        {
          name: baseName,
          tagline: 'Imported from PNG portrait (customize bio & voice)',
        },
        ownerId,
        'png_v2',
        thumbnail
      );
      return { character: fallback, rawFileBlob: file };
    }
    const character = normalizeRawCardToCharacter(payload, ownerId, 'png_v2', thumbnail);
    return { character, rawFileBlob: file };
  }

  throw new Error('Please choose a standard PNG V2 character card (.png) or a JSON file (.json).');
}

/** Serializes a CharacterCard into standard Character Card Spec V2 JSON */
export function buildCharacterCardV2Json(character: CharacterCard): Record<string, unknown> {
  return {
    spec: 'chara_card_v2',
    spec_version: '2.0',
    data: {
      name: character.name,
      description: character.description,
      personality: character.personality,
      scenario: character.scenario,
      first_mes: character.firstMessage,
      system_prompt: character.systemPrompt,
      creator_notes: character.tagline,
      tags: character.tags,
      role: character.role,
      voiceName: character.voiceName,
      extensions: {
        after_hours: {
          voiceName: character.voiceName,
          role: character.role,
          tagline: character.tagline,
        },
      },
    },
  };
}

// CRC32 table for PNG chunk generation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createTextChunk(keyword: string, text: string): Uint8Array {
  const keyBytes = new TextEncoder().encode(keyword);
  const valBytes = new TextEncoder().encode(text);
  const dataLen = keyBytes.length + 1 + valBytes.length;
  const chunk = new Uint8Array(12 + dataLen);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, dataLen, false);
  chunk[4] = 0x74; // t
  chunk[5] = 0x45; // E
  chunk[6] = 0x58; // X
  chunk[7] = 0x74; // t
  chunk.set(keyBytes, 8);
  chunk[8 + keyBytes.length] = 0;
  chunk.set(valBytes, 9 + keyBytes.length);
  const crc = crc32(chunk.slice(4, 8 + dataLen));
  view.setUint32(8 + dataLen, crc, false);
  return chunk;
}

/** Renders a portable PNG V2 Character Card Blob with embedded `chara` metadata chunk */
export async function exportCharacterAsPngV2(
  character: CharacterCard,
  portraitSrc?: string | null
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable for PNG export');

  // Atmospheric studio card background fallback
  const grad = ctx.createLinearGradient(0, 0, 0, 800);
  grad.addColorStop(0, '#1C1F26');
  grad.addColorStop(1, '#0E0F12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 600, 800);

  if (portraitSrc) {
    try {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const scale = Math.max(600 / img.width, 800 / img.height);
          const w = img.width * scale;
          const h = img.height * scale;
          ctx.drawImage(img, (600 - w) / 2, (800 - h) / 2, w, h);
          resolve();
        };
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = portraitSrc;
      });
    } catch {
      // Keep clean atmospheric gradient fallback
    }
  }

  // Subtle bottom editorial scrim & title footer on exported card
  const scrim = ctx.createLinearGradient(0, 560, 0, 800);
  scrim.addColorStop(0, 'rgba(14,15,18,0)');
  scrim.addColorStop(1, 'rgba(14,15,18,0.88)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 560, 600, 240);
  ctx.fillStyle = '#F4F1EA';
  ctx.font = '600 34px Georgia, serif';
  ctx.fillText(character.name, 36, 728);
  ctx.fillStyle = '#D98A3C';
  ctx.font = '500 18px sans-serif';
  ctx.fillText(character.role, 36, 760);

  const rawPngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encode failed'))), 'image/png');
  });

  const pngBytes = new Uint8Array(await rawPngBlob.arrayBuffer());
  const v2Json = JSON.stringify(buildCharacterCardV2Json(character));
  const b64 = encodeUtf8Base64(v2Json);
  const charaChunk = createTextChunk('chara', b64);

  // Inject right before IEND chunk (last 12 bytes of standard PNG)
  const insertPos = Math.max(8, pngBytes.length - 12);
  const out = new Uint8Array(pngBytes.length + charaChunk.length);
  out.set(pngBytes.slice(0, insertPos), 0);
  out.set(charaChunk, insertPos);
  out.set(pngBytes.slice(insertPos), insertPos + charaChunk.length);

  return new Blob([out], { type: 'image/png' });
}
