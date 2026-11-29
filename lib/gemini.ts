import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import type { Campaign, CharacterCard } from './types';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

/** Natural voice command & narrative RPG function declarations for in-scene play */
export const ROLEPLAY_TOOLS: FunctionDeclaration[] = [
  {
    name: 'change_scene',
    description:
      'Shift the current role-play location, time of day, or mood when the player requests a scene change by voice or narrative progression moves to a new place.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sceneId: {
          type: Type.STRING,
          description:
            'Closest matching visual backdrop ID: scene_cafe_dusk, scene_studio_night, or scene_rooftop_golden.',
        },
        sceneTitle: {
          type: Type.STRING,
          description: 'Short cinematic title for the new location (e.g. "Mercer Street Corner Café").',
        },
        sceneLocation: {
          type: Type.STRING,
          description: 'Concrete realistic description of the setting.',
        },
        sceneTimeOfDay: {
          type: Type.STRING,
          description: 'One of: morning, afternoon, dusk, night, late_night.',
        },
        sceneMood: {
          type: Type.STRING,
          description: 'Short atmospheric mood phrase.',
        },
      },
      required: ['sceneTitle', 'sceneLocation', 'sceneTimeOfDay', 'sceneMood'],
    },
  },
  {
    name: 'update_relationship',
    description:
      'Adjust Trust, Warmth, or Tension deltas (-20 to +20) based on a meaningful emotional turn, confession, boundary crossed, or moment of connection.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        trustDelta: {
          type: Type.INTEGER,
          description: 'Change in Trust (-20 to 20).',
        },
        warmthDelta: {
          type: Type.INTEGER,
          description: 'Change in Warmth (-20 to 20).',
        },
        tensionDelta: {
          type: Type.INTEGER,
          description: 'Change in Tension (-20 to 20).',
        },
        reason: {
          type: Type.STRING,
          description: 'Concise 1-sentence note explaining why the dynamic shifted.',
        },
      },
      required: ['trustDelta', 'warmthDelta', 'tensionDelta', 'reason'],
    },
  },
  {
    name: 'switch_character',
    description:
      'Switch the active scene partner to another character from the roster when the player asks to speak with or bring in another character.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        characterName: {
          type: Type.STRING,
          description: 'Name of the character to bring into the scene.',
        },
        entranceNote: {
          type: Type.STRING,
          description: 'Brief narrative cue for how they enter or take over the scene.',
        },
      },
      required: ['characterName'],
    },
  },
  {
    name: 'record_journal_entry',
    description:
      'Log a memorable story beat, promise, revelation, or turning point in the player’s Story Journal—especially when asked to remember or note something.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        entry: {
          type: Type.STRING,
          description: 'Concise 1-sentence journal entry (under 240 characters).',
        },
      },
      required: ['entry'],
    },
  },
  {
    name: 'open_panel',
    description:
      'Open or close an interface drawer on voice command (e.g. "open my journal", "show character vault", "open backup", "show transcript", "close panel").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        panel: {
          type: Type.STRING,
          description: 'One of: none, transcript, vault, journal, backup, commands.',
        },
      },
      required: ['panel'],
    },
  },
];

/** Setup tool declarations for the starting Live AI Story Architect assistant */
export const ARCHITECT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'set_protagonist',
    description:
      'Update the player’s protagonist details and campaign title as they brainstorm their role in the story.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaignTitle: {
          type: Type.STRING,
          description: 'Evocative filmic title for the story.',
        },
        protagonistName: {
          type: Type.STRING,
          description: 'Name of the player character.',
        },
        protagonistRole: {
          type: Type.STRING,
          description: 'Grounded contemporary occupation or life role.',
        },
        protagonistPremise: {
          type: Type.STRING,
          description: 'Brief 1-2 sentence personal dilemma or hook starting the story.',
        },
      },
    },
  },
  {
    name: 'select_scene',
    description: 'Set the starting location, time of day, and mood for the opening scene.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sceneId: {
          type: Type.STRING,
          description: 'scene_cafe_dusk, scene_studio_night, or scene_rooftop_golden.',
        },
        sceneTitle: { type: Type.STRING },
        sceneLocation: { type: Type.STRING },
        sceneTimeOfDay: {
          type: Type.STRING,
          description: 'One of: morning, afternoon, dusk, night, late_night.',
        },
        sceneMood: { type: Type.STRING },
      },
      required: ['sceneId'],
    },
  },
  {
    name: 'select_character',
    description: 'Select which existing or imported character the player will meet first.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        characterName: {
          type: Type.STRING,
          description: 'Name of the character from the available roster.',
        },
      },
      required: ['characterName'],
    },
  },
  {
    name: 'create_character_draft',
    description:
      'Create a brand-new realistic contemporary AI character card based on the player’s spoken or typed description.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        role: { type: Type.STRING },
        tagline: { type: Type.STRING },
        personality: { type: Type.STRING },
        description: { type: Type.STRING },
        scenario: { type: Type.STRING },
        firstMessage: { type: Type.STRING },
        voiceName: {
          type: Type.STRING,
          description: 'One of: Kore, Charon, Zephyr, Puck, Fenrir.',
        },
      },
      required: ['name', 'role', 'personality', 'description', 'firstMessage'],
    },
  },
  {
    name: 'launch_story',
    description:
      'Transition from the Story Architect studio directly into the active live scene once the player says they are ready to begin.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        openingNote: {
          type: Type.STRING,
          description: 'Brief warm handoff line before the scene opens.',
        },
      },
    },
  },
];

export function buildArchitectSystemInstruction(
  campaign: Campaign,
  roster: CharacterCard[]
): string {
  const rosterSummary = roster
    .map((c) => `- ${c.name} (${c.role}, voice: ${c.voiceName}): ${c.tagline}`)
    .join('\n');

  return [
    'You are the Live Story Architect for "After Hours", a realistic contemporary drama role-play game.',
    'Your role is to warmly and concisely help the player design their protagonist, pick or customize an opening scene, choose a character (or co-create a brand-new realistic character card), and start playing.',
    'Keep spoken responses natural, collaborative, and crisp (2-3 sentences per turn). Avoid robotic lists or gamey jargon.',
    'Whenever the player shares a preference (their name, job, premise, scene choice, character choice, or a new character idea), IMMEDIATELY call the matching tool (set_protagonist, select_scene, select_character, create_character_draft) so their live Story Brief updates on screen.',
    'When the player says they are ready to start or enter the scene, call launch_story.',
    '',
    'Available scenes:',
    '- scene_cafe_dusk: Mercer Street Corner Café (dusk, rain-streaked neighborhood café)',
    '- scene_studio_night: Fourth-Floor Loft Studio (late_night, warm brick creative loft)',
    '- scene_rooftop_golden: St. Clair Rooftop Terrace (night, twilight rooftop string lights)',
    '',
    'Available cast roster:',
    rosterSummary,
    '',
    `Current draft brief: Title="${campaign.title}", Protagonist="${campaign.protagonistName}" (${campaign.protagonistRole}), Premise="${campaign.protagonistPremise}", Scene="${campaign.sceneTitle}".`,
  ].join('\n');
}

export function buildRoleplaySystemInstruction(
  character: CharacterCard,
  campaign: Campaign,
  rosterNames: string[],
  recentTranscript?: string
): string {
  return [
    `You are playing ${character.name}, ${character.role}, in the realistic contemporary drama role-play game "After Hours".`,
    '',
    'CHARACTER IDENTITY:',
    `Tagline: ${character.tagline}`,
    `Personality: ${character.personality}`,
    `Backstory & Context: ${character.description}`,
    `Opening Scenario: ${character.scenario}`,
    character.systemPrompt ? `Performance Direction: ${character.systemPrompt}` : '',
    '',
    'CURRENT SCENE & PLAYER:',
    `Player Character: ${campaign.protagonistName} — ${campaign.protagonistRole}`,
    `Story Premise: ${campaign.protagonistPremise}`,
    `Location: ${campaign.sceneTitle} (${campaign.sceneLocation})`,
    `Time & Mood: ${campaign.sceneTimeOfDay} — ${campaign.sceneMood}`,
    `Current Relationship State: Trust ${campaign.trust}/100, Warmth ${campaign.warmth}/100, Tension ${campaign.tension}/100`,
    `Other characters in the cast roster who can be switched in on request: ${rosterNames.join(', ')}`,
    '',
    'ACTING & NATURAL VOICE COMMAND RULES:',
    '1. Stay authentically in character as a grounded, emotionally nuanced real human. Speak naturally and concisely (2-4 sentences typically) with zero AI assistant clichés, no markdown headers, and no stage-direction asterisks when speaking aloud.',
    '2. If the player streams webcam video, organically notice genuine visual cues (expressions, gestures, objects they hold up) without sounding creepy or robotic.',
    '3. Honor natural voice commands seamlessly using your tools: if the player asks to change location/time/mood, call change_scene; if they ask to switch to another character, call switch_character; if they ask to note/remember a story beat or promise, call record_journal_entry; if they ask to open/close journal, character vault, transcript, backup, or commands, call open_panel.',
    '4. Whenever a meaningful emotional shift happens in the conversation, call update_relationship with realistic small deltas (-12 to +12) so the live relationship gauges reflect the moment.',
    recentTranscript ? `\nRECENT CONVERSATION CONTINUITY:\n${recentTranscript}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
