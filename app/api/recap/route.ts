import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import type { Campaign, CharacterCard, DialogueMessage } from '@/lib/types';

interface RecapBody {
  mode: 'recap' | 'analyze_card';
  campaign?: Campaign;
  messages?: DialogueMessage[];
  character?: Partial<CharacterCard>;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RecapBody;
    const ai = getGeminiClient();

    if (body.mode === 'analyze_card' && body.character) {
      const prompt = [
        'Analyze this role-play character card and recommend the best realistic Gemini Live voice persona from [Kore, Charon, Zephyr, Puck, Fenrir], a crisp 1-line tagline (under 100 chars), and 3-4 short single-word/two-word tags.',
        `Name: ${body.character.name ?? 'Unknown'}`,
        `Role: ${body.character.role ?? ''}`,
        `Personality: ${body.character.personality ?? ''}`,
        `Description: ${body.character.description ?? ''}`,
      ].join('\n');

      const res = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              voiceName: { type: Type.STRING },
              tagline: { type: Type.STRING },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['voiceName', 'tagline', 'tags'],
          },
        },
      });

      const parsed = JSON.parse((res.text ?? '{}').trim()) as {
        voiceName?: string;
        tagline?: string;
        tags?: string[];
      };
      return NextResponse.json(parsed);
    }

    if (body.mode === 'recap' && body.campaign) {
      const lines = (body.messages ?? [])
        .slice(-30)
        .map((m) => `${m.speakerName}: ${m.content}`)
        .join('\n');

      const prompt = [
        'Write a crisp, literary 2-3 sentence chapter recap for a realistic contemporary drama role-play story.',
        `Story Title: ${body.campaign.title}`,
        `Protagonist: ${body.campaign.protagonistName} (${body.campaign.protagonistRole})`,
        `Current Scene: ${body.campaign.sceneTitle} (${body.campaign.sceneTimeOfDay})`,
        `Relationship Metrics: Trust ${body.campaign.trust}/100, Warmth ${body.campaign.warmth}/100, Tension ${body.campaign.tension}/100`,
        lines ? `Recent Dialogue:\n${lines}` : `Premise: ${body.campaign.protagonistPremise}`,
      ].join('\n');

      const res = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
      });

      return NextResponse.json({
        summary: (res.text ?? '').trim(),
      });
    }

    return NextResponse.json({ error: 'Invalid recap request mode.' }, { status: 400 });
  } catch (err) {
    console.error('Error in /api/recap:', err);
    const message = err instanceof Error ? err.message : 'Unable to generate recap.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
