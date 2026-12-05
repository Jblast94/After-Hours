import { CharacterCard } from './types';

export async function parseCharacterCardFile(file: File): Promise<CharacterCard> {
  const text = await file.text();
  // Check if JSON
  if (file.type === 'application/json' || text.trim().startsWith('{')) {
    try {
      const data = JSON.parse(text);
      return normalizeCardData(data, file.name);
    } catch (e) {
      throw new Error('Invalid JSON character card: ' + (e as Error).message);
    }
  }

  // If PNG, parse V2 chunks or text chunks for 'chara'
  try {
    const buffer = await file.arrayBuffer();
    const decoder = new TextDecoder();
    const uint8 = new Uint8Array(buffer);
    const binString = decoder.decode(uint8);

    // Look for 'chara' keyword in PNG text chunks
    const charaIndex = binString.indexOf('chara');
    if (charaIndex !== -1) {
      // Extract following JSON string
      const jsonStart = binString.indexOf('{', charaIndex);
      const jsonEnd = binString.lastIndexOf('}');
      if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
        const jsonStr = binString.substring(jsonStart, jsonEnd + 1);
        const data = JSON.parse(jsonStr);
        return normalizeCardData(data, file.name);
      }
    }

    // Fallback: search for any large JSON object in the binary string
    const firstBrace = binString.indexOf('{');
    const lastBrace = binString.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const jsonStr = binString.substring(firstBrace, lastBrace + 1);
      const data = JSON.parse(jsonStr);
      return normalizeCardData(data, file.name);
    }

    throw new Error('Could not find valid character metadata chunk in PNG.');
  } catch (err) {
    throw new Error('Failed to parse PNG character card: ' + (err as Error).message);
  }
}

function normalizeCardData(data: Record<string, unknown>, filename: string): CharacterCard {
  const spec = (data.data as Record<string, unknown>) || data;
  const name = (spec.name as string) || (spec.char_name as string) || filename.replace(/\.[^/.]+$/, '');
  const description = (spec.description as string) || (spec.char_persona as string) || 'A mysterious persona ready for interactive role-play.';
  const personality = (spec.personality as string) || (spec.world_scenario as string) || 'Engaging, responsive, and nuanced.';
  const firstMessage = (spec.first_mes as string) || (spec.first_message as string) || 'Hello. Let us begin our story.';
  const scenario = (spec.scenario as string) || (spec.world_scenario as string) || 'An intimate dramatic encounter.';
  const tagline = (spec.tagline as string) || (spec.creator_notes as string) || 'Custom Imported Character';

  return {
    id: 'imported-' + Math.random().toString(36).substring(2, 9),
    name,
    tagline,
    description,
    personality,
    firstMessage,
    scenario,
    avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=800',
    voiceName: 'Puck',
    relationship: 50,
    tags: ['Imported', 'Custom']
  };
}
