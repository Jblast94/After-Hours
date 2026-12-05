import { NextRequest, NextResponse } from 'next/server';
import { ai } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  try {
    const { transcript, characterName } = await req.json();

    const textToSummarize = transcript.map((m: { senderName: string; text: string }) => `${m.senderName}: ${m.text}`).join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [{ text: `Summarize this role-play transcript with ${characterName} into a dramatic journal entry title and a 2-paragraph narrative summary of key relationship developments:\n\n${textToSummarize}` }]
        }
      ],
      config: {
        temperature: 0.7,
      }
    });

    const fullText = response.text || 'An intense encounter filled with unspoken words and shifting dynamics.';
    const lines = fullText.split('\n').filter(Boolean);
    const title = lines[0]?.replace(/^#+\s*/, '') || 'Evening Encounter';
    const summary = lines.slice(1).join('\n') || fullText;

    return NextResponse.json({ title, summary });
  } catch (error) {
    console.error('Recap API Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
