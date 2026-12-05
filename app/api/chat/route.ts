import { NextRequest, NextResponse } from 'next/server';
import { ai } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  try {
    const { character, messages, userMessage } = await req.json();

    const systemInstruction = `You are roleplaying as ${character.name}.
Tagline: ${character.tagline}
Description: ${character.description}
Personality: ${character.personality}
Scenario: ${character.scenario}

Respond in character with rich sensory detail, dialogue, and emotional nuance. Never break character. Keep responses immersive and natural.`;

    const chatHistory = messages.map((m: { senderName: string; text: string }) => ({
      role: m.senderName === character.name ? 'model' : 'user',
      parts: [{ text: m.text }]
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        ...chatHistory,
        { role: 'user', parts: [{ text: userMessage }] }
      ],
      config: {
        systemInstruction,
        temperature: 0.9,
      }
    });

    const reply = response.text || '...';
    return NextResponse.json({ reply });
  } catch (error) {
    console.error('Chat API Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
