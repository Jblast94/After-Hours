import { NextRequest, NextResponse } from 'next/server';
import { getServerAi } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  try {
    const { character, messages, userMessage } = await req.json();

    if (!character || typeof userMessage !== 'string' || !userMessage.trim()) {
      return NextResponse.json({ error: 'Invalid chat request payload.' }, { status: 400 });
    }

    const systemInstruction = `You are roleplaying as ${character.name}.
Tagline: ${character.tagline}
Description: ${character.description}
Personality: ${character.personality}
Scenario: ${character.scenario}

Respond in character with rich sensory detail, dialogue, and emotional nuance. Never break character. Keep responses immersive, concise (1 to 3 paragraphs), and natural.`;

    const chatHistory = (Array.isArray(messages) ? messages : [])
      .slice(-20)
      .map((m: { senderName?: string; sender?: string; text: string }) => {
        const name = m.senderName || m.sender || '';
        return {
          role: name === character.name ? 'model' : 'user',
          parts: [{ text: m.text }],
        };
      });

    const response = await getServerAi().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        ...chatHistory,
        { role: 'user', parts: [{ text: userMessage }] },
      ],
      config: {
        systemInstruction,
      },
    });

    const reply = response.text || '...';
    return NextResponse.json({ reply });
  } catch (error) {
    console.error('Chat API Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
