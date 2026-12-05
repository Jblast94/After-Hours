import { NextRequest, NextResponse } from 'next/server';
import { createAuthenticatedSupabaseClient } from '@/lib/supabase-server';

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;

function clampText(value: unknown, max: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, max);
}

export async function GET(req: NextRequest) {
  const authResult = await createAuthenticatedSupabaseClient(req.headers.get('authorization'));
  if ('error' in authResult) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const { client, user } = authResult;
  const characterId = req.nextUrl.searchParams.get('characterId');

  let query = client
    .from('journal_entries')
    .select('id, character_id, character_name, scene_title, title, summary, created_at')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (characterId && VALID_ID.test(characterId)) {
    query = query.eq('character_id', characterId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const entries = (data || []).map((row) => ({
    id: row.id,
    characterId: row.character_id,
    sceneTitle: row.scene_title || 'Current Stage',
    title: row.title,
    summary: row.summary,
    timestamp: new Date(row.created_at).getTime(),
  }));

  return NextResponse.json({ entries });
}

export async function POST(req: NextRequest) {
  const authResult = await createAuthenticatedSupabaseClient(req.headers.get('authorization'));
  if ('error' in authResult) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = clampText(body.id, 128);
    const characterId = clampText(body.characterId, 128);
    const title = clampText(body.title, 200);
    const summary = clampText(body.summary, 6000);

    if (!VALID_ID.test(id) || !VALID_ID.test(characterId) || !title || !summary) {
      return NextResponse.json(
        { error: 'Valid id, characterId, title, and summary are required.' },
        { status: 400 }
      );
    }

    const transcript = Array.isArray(body.transcript)
      ? body.transcript
          .slice(-200)
          .map((item) => {
            const rec = item as { sender?: unknown; text?: unknown };
            return {
              sender: clampText(rec?.sender, 80, 'Speaker'),
              text: clampText(rec?.text, 2000),
            };
          })
          .filter((item) => item.text.length > 0)
      : [];

    const { client, user } = authResult;
    const { error } = await client.from('journal_entries').insert({
      id,
      owner_id: user.id,
      character_id: characterId,
      character_name: clampText(body.characterName, 120),
      scene_title: clampText(body.sceneTitle, 160, 'Current Stage'),
      title,
      summary,
      transcript,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, id });
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
}
