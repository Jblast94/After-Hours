import { CharacterCard } from './types';
import defaultPortrait from '@/src/assets/images/portrait_elena_vance_1795948640089.jpg';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || defaultPortrait.src));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function extractPngCharaChunk(buffer: ArrayBuffer): Record<string, unknown> | null {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  // Check PNG signature
  if (
    bytes.length < 8 ||
    bytes[0] !== 137 ||
    bytes[1] !== 80 ||
    bytes[2] !== 78 ||
    bytes[3] !== 71
  ) {
    return null;
  }

  let offset = 8;
  const asciiDecoder = new TextDecoder('latin1');

  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = asciiDecoder.decode(bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > bytes.length) break;

    if (type === 'tEXt') {
      const chunkBytes = bytes.subarray(dataStart, dataEnd);
      const nullIdx = chunkBytes.indexOf(0);
      if (nullIdx !== -1) {
        const keyword = asciiDecoder.decode(chunkBytes.subarray(0, nullIdx));
        if (keyword === 'chara' || keyword === 'ccv3') {
          const rawValue = asciiDecoder.decode(chunkBytes.subarray(nullIdx + 1));
          try {
            const decoded = decodeBase64Utf8(rawValue);
            return JSON.parse(decoded) as Record<string, unknown>;
          } catch {
            try {
              return JSON.parse(rawValue) as Record<string, unknown>;
            } catch {
              // continue searching
            }
          }
        }
      }
    }

    offset = dataEnd + 4; // skip CRC
  }

  return null;
}

export async function parseCharacterCardFile(file: File): Promise<CharacterCard> {
  if (file.type === 'application/json' || file.name.toLowerCase().endsWith('.json')) {
    const text = await file.text();
    try {
      const data = JSON.parse(text) as Record<string, unknown>;
      return normalizeCardData(data, file.name, defaultPortrait.src);
    } catch (e) {
      throw new Error('Invalid JSON character card: ' + (e as Error).message);
    }
  }

  // PNG V2/V3 card parsing
  const buffer = await file.arrayBuffer();
  const avatarDataUrl = await fileToDataUrl(file).catch(() => defaultPortrait.src);

  const parsedChunk = extractPngCharaChunk(buffer);
  if (parsedChunk) {
    return normalizeCardData(parsedChunk, file.name, avatarDataUrl);
  }

  throw new Error('Could not find a valid TavernAI V2/V3 "chara" metadata chunk in this PNG.');
}

function normalizeCardData(
  data: Record<string, unknown>,
  filename: string,
  avatarUrl: string
): CharacterCard {
  const spec = (data.data as Record<string, unknown>) || data;
  const name =
    (spec.name as string) ||
    (spec.char_name as string) ||
    filename.replace(/\.[^/.]+$/, '');
  const description =
    (spec.description as string) ||
    (spec.char_persona as string) ||
    'A mysterious persona ready for interactive role-play.';
  const personality =
    (spec.personality as string) ||
    (spec.world_scenario as string) ||
    'Engaging, responsive, and nuanced.';
  const firstMessage =
    (spec.first_mes as string) ||
    (spec.first_message as string) ||
    'Hello. Let us begin our story.';
  const scenario =
    (spec.scenario as string) ||
    (spec.world_scenario as string) ||
    'An intimate dramatic encounter.';
  const tagline =
    (spec.tagline as string) ||
    (spec.creator_notes as string) ||
    'Custom Imported Character';

  return {
    id: 'imported-' + Math.random().toString(36).substring(2, 9),
    name,
    tagline,
    description,
    personality,
    firstMessage,
    scenario,
    avatarUrl,
    voiceName: (spec.voiceName as string) || 'Aoede',
    relationship: 50,
    tags: Array.isArray(spec.tags)
      ? (spec.tags as string[]).slice(0, 6)
      : ['Imported', 'Custom'],
  };
}
