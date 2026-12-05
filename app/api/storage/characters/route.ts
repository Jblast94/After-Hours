import { NextRequest, NextResponse } from 'next/server';
import {
  createAuthenticatedSupabaseClient,
  sanitizeSafeAvatarUrl,
} from '@/lib/supabase-server';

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
  const { data, error } = await client
    .from('characters')
    .select(
      'id, name, tagline, description, personality, first_message, scenario, avatar_url, voice_name, relationship, tags, system_prompt'
    )
    .eq('owner_id', user.id)
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const characters = (data || []).map((row) => ({
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    personality: row.personality,
    firstMessage: row.first_message,
    scenario: row.scenario,
    avatarUrl: row.avatar_url,
    voiceName: row.voice_name,
    relationship: row.relationship,
    tags: Array.isArray(row.tags) ? row.tags : [],
    systemPrompt: row.system_prompt ?? undefined,
  }));

  return NextResponse.json({ characters });
}

export async function POST(req: NextRequest) {
  const authResult = await createAuthenticatedSupabaseClient(req.headers.get('authorization'));
  if ('error' in authResult) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = clampText(body.id, 128);
    const name = clampText(body.name, 100);

    if (!VALID_ID.test(id) || !name) {
      return NextResponse.json(
        { error: 'Character id and name are required and must be valid.' },
        { status: 400 }
      );
    }

    const relationshipRaw = Number(body.relationship);
    const relationship = Number.isFinite(relationshipRaw)
      ? Math.min(100, Math.max(0, Math.round(relationshipRaw)))
      : 50;

    const tags = Array.isArray(body.tags)
      ? body.tags
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 12)
      : [];

    const { client, user } = authResult;
    const { error } = await client.from('characters').upsert(
      {
        id,
        owner_id: user.id,
        name,
        tagline: clampText(body.tagline, 200),
        description: clampText(body.description, 4000),
        personality: clampText(body.personality, 2000),
        first_message: clampText(body.firstMessage, 2000),
        scenario: clampText(body.scenario, 2500),
        avatar_url: sanitizeSafeAvatarUrl(body.avatarUrl),
        voice_name: clampText(body.voiceName, 40, 'Aoede'),
        relationship,
        tags,
        system_prompt:
          typeof body.systemPrompt === 'string' ? body.systemPrompt.trim().slice(0, 4000) : null,
      },
      { onConflict: 'owner_id,id' }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, id });
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const authResult = await createAuthenticatedSupabaseClient(req.headers.get('authorization'));
  if ('error' in authResult) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const id = req.nextUrl.searchParams.get('id') || '';
  if (!VALID_ID.test(id)) {
    return NextResponse.json({ error: 'Valid character id query parameter is required.' }, { status: 400 });
  }

  const { client, user } = authResult;
  const { error } = await client
    .from('characters')
    .delete()
    .eq('owner_id', user.id)
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
