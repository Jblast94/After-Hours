import { NextRequest, NextResponse } from 'next/server';
import {
  ARCHITECT_TOOLS,
  buildArchitectSystemInstruction,
  getGeminiClient,
} from '@/lib/gemini';
import type { Campaign, CharacterCard } from '@/lib/types';

interface ArchitectMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ArchitectRequestBody {
  message: string;
  campaign: Campaign;
  roster: CharacterCard[];
  history: ArchitectMessage[];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ArchitectRequestBody;
    if (!body.message?.trim() || !body.campaign) {
      return NextResponse.json(
        { error: 'Missing message or campaign context.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const systemInstruction = buildArchitectSystemInstruction(
      body.campaign,
      body.roster ?? []
    );

    const historyTurns = (body.history ?? []).slice(-18).map((m) => ({
      role: m.role === 'user' ? ('user' as const) : ('model' as const),
      parts: [{ text: m.content }],
    }));

    const contents = [
      ...historyTurns,
      { role: 'user' as const, parts: [{ text: body.message.trim() }] },
    ];

    const response1 = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: ARCHITECT_TOOLS }],
      },
    });

    const toolCalls = (response1.functionCalls ?? []).map((fc, idx) => ({
      id: fc.id ?? `arch_${Date.now()}_${idx}`,
      name: fc.name ?? '',
      args: (fc.args ?? {}) as Record<string, unknown>,
    }));

    let replyText = (response1.text ?? '').trim();

    if (!replyText && toolCalls.length > 0 && response1.candidates?.[0]?.content) {
      const response2 = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          ...contents,
          response1.candidates[0].content,
          {
            role: 'user' as const,
            parts: toolCalls.map((tc) => ({
              functionResponse: {
                id: tc.id,
                name: tc.name,
                response: { updated: true },
              },
            })),
          },
        ],
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: ARCHITECT_TOOLS }],
        },
      });
      replyText = (response2.text ?? '').trim();
    }

    return NextResponse.json({
      text: replyText,
      toolCalls,
    });
  } catch (err) {
    console.error('Error in /api/assistant:', err);
    const message =
      err instanceof Error ? err.message : 'Story Architect encountered an error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
