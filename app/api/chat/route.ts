import { NextRequest, NextResponse } from 'next/server';
import {
  ROLEPLAY_TOOLS,
  buildRoleplaySystemInstruction,
  getGeminiClient,
} from '@/lib/gemini';
import type { Campaign, CharacterCard, DialogueMessage } from '@/lib/types';

interface ChatRequestBody {
  message: string;
  character: CharacterCard;
  campaign: Campaign;
  rosterNames: string[];
  history: DialogueMessage[];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    if (!body.message?.trim() || !body.character || !body.campaign) {
      return NextResponse.json(
        { error: 'Missing required role-play message, character, or campaign state.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const systemInstruction = buildRoleplaySystemInstruction(
      body.character,
      body.campaign,
      body.rosterNames ?? []
    );

    const historyTurns = (body.history ?? []).slice(-24).map((m) => ({
      role: m.speaker === 'user' ? ('user' as const) : ('model' as const),
      parts: [{ text: `${m.speaker === 'director' ? '[Scene Note] ' : ''}${m.content}` }],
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
        tools: [{ functionDeclarations: ROLEPLAY_TOOLS }],
      },
    });

    const toolCalls = (response1.functionCalls ?? []).map((fc, idx) => ({
      id: fc.id ?? `tool_${Date.now()}_${idx}`,
      name: fc.name ?? '',
      args: (fc.args ?? {}) as Record<string, unknown>,
    }));

    let replyText = (response1.text ?? '').trim();

    // If model emitted tool calls without spoken text, send tool acknowledgement to get the in-character line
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
                response: { applied: true, status: 'ok' },
              },
            })),
          },
        ],
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: ROLEPLAY_TOOLS }],
        },
      });
      replyText = (response2.text ?? '').trim();
    }

    return NextResponse.json({
      text: replyText,
      toolCalls,
    });
  } catch (err) {
    console.error('Error in /api/chat:', err);
    const message =
      err instanceof Error ? err.message : 'Unable to generate character response.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
