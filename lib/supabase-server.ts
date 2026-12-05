import { createClient, type SupabaseClient, type User as SupabaseUser } from '@supabase/supabase-js';

export type BackendProvider = 'firebase' | 'supabase';

export function getActiveBackendProvider(): BackendProvider {
  const raw = (
    process.env.BACKEND_PROVIDER ||
    process.env.NEXT_PUBLIC_BACKEND_PROVIDER ||
    'firebase'
  ).toLowerCase();
  return raw === 'supabase' ? 'supabase' : 'firebase';
}

export function getSupabaseServerConfig(): { url: string; anonKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!url || !anonKey) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
  } catch {
    return null;
  }

  return { url, anonKey };
}

export async function createAuthenticatedSupabaseClient(
  authHeader: string | null
): Promise<{ client: SupabaseClient; user: SupabaseUser } | { error: string; status: number }> {
  if (getActiveBackendProvider() !== 'supabase') {
    return { error: 'Local Supabase backend is not enabled on this server.', status: 400 };
  }

  const config = getSupabaseServerConfig();
  if (!config) {
    return {
      error: 'Supabase environment variables (SUPABASE_URL, SUPABASE_ANON_KEY) are not configured.',
      status: 503,
    };
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 'Missing Authorization Bearer token.', status: 401 };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { error: 'Empty Authorization Bearer token.', status: 401 };
  }

  const client = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    return { error: 'Invalid or expired Supabase session token.', status: 401 };
  }

  return { client, user: data.user };
}

export function sanitizeSafeAvatarUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim().slice(0, 290000);
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}
