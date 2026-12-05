import { NextRequest, NextResponse } from 'next/server';
import { getServerAi } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  try {
    const { transcript, characterName } = await req.json();

    if (!Array.isArray(transcript) || transcript.length === 0) {
      return NextResponse.json({ error: 'Transcript is required.' }, { status: 400 });
    }

    const textToSummarize = transcript
      .map((m: { senderName?: string; sender?: string; text: string }) => `${m.senderName || m.sender || 'Speaker'}: ${m.text}`)
      .join('\n');

    const response = await getServerAi().models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Summarize this role-play transcript with ${characterName || 'the character'} into a dramatic journal entry title on the first line followed by a 2-paragraph narrative summary of key relationship developments:\n\n${textToSummarize}`,
            },
          ],
        },
      ],
    });

    const fullText = response.text || 'An intense encounter filled with unspoken words and shifting dynamics.';
    const lines = fullText.split('\n').filter(Boolean);
    const title = lines[0]?.replace(/^#+\s*/, '').replace(/^\*\*|\*\*$/g, '') || 'Evening Encounter';
    const summary = lines.slice(1).join('\n') || fullText;

    return NextResponse.json({ title, summary });
  } catch (error) {
    console.error('Recap API Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
