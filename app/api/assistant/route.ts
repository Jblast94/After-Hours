import { NextRequest, NextResponse } from 'next/server';
import { ai, STORY_ARCHITECT_SYSTEM_PROMPT } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  try {
    const { messages, userMessage } = await req.json();

    const history = (messages || []).map((m: { sender: string; text: string }) => ({
      role: m.sender === 'architect' ? 'model' : 'user',
      parts: [{ text: m.text }]
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        ...history,
        { role: 'user', parts: [{ text: userMessage }] }
      ],
      config: {
        systemInstruction: STORY_ARCHITECT_SYSTEM_PROMPT,
        temperature: 0.85,
      }
    });

    return NextResponse.json({ reply: response.text || 'Let us continue shaping your character.' });
  } catch (error) {
    console.error('Assistant API Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
