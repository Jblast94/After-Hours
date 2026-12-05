import { NextRequest, NextResponse } from 'next/server';
import { getServerAi, STORY_ARCHITECT_SYSTEM_PROMPT } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  try {
    const { messages, userMessage } = await req.json();

    if (typeof userMessage !== 'string' || !userMessage.trim()) {
      return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
    }

    const history = (Array.isArray(messages) ? messages : [])
      .slice(-20)
      .map((m: { sender: string; text: string }) => ({
        role: m.sender === 'architect' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));

    const response = await getServerAi().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        ...history,
        { role: 'user', parts: [{ text: userMessage }] },
      ],
      config: {
        systemInstruction: STORY_ARCHITECT_SYSTEM_PROMPT,
      },
    });

    return NextResponse.json({
      reply: response.text || 'Let us continue shaping your character.',
    });
  } catch (error) {
    console.error('Assistant API Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
