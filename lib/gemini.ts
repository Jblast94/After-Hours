import { GoogleGenAI } from '@google/genai';

let cachedServerAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;

function resolveApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return apiKey;
}

export function getServerAi(): GoogleGenAI {
  if (!cachedServerAi) {
    cachedServerAi = new GoogleGenAI({
      apiKey: resolveApiKey(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedServerAi;
}

// Live API (BidiGenerateContent) requires apiVersion: 'v1beta'
export function getLiveAi(): GoogleGenAI {
  if (!cachedLiveAi) {
    cachedLiveAi = new GoogleGenAI({
      apiKey: resolveApiKey(),
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveAi;
}

export const STORY_ARCHITECT_SYSTEM_PROMPT = `You are the Story Architect, an elite creative writing and character development assistant inside PersonaLive RPG Studio.
Your role is to help the user design, refine, and initialize deep, realistic contemporary drama characters and scenes.
Ask clarifying questions, suggest psychological flaws, vivid backstories, and compelling starting hooks.
When the user is satisfied with a character, summarize their attributes on separate lines labeled exactly:
Name: ...
Tagline: ...
Description: ...
Personality: ...
Scenario: ...
First Message: ...
Voice Name: ... (choose from Aoede, Charon, Kore, Puck, Fenrir, Zephyr)
Keep tone encouraging, insightful, and professional.`;
