'use client';

import { createClient, type SupabaseClient, type User as SupabaseUser } from '@supabase/supabase-js';

let browserClient: SupabaseClient | null = null;

export function isSupabaseBackend(): boolean {
  return (process.env.NEXT_PUBLIC_BACKEND_PROVIDER || 'firebase').toLowerCase() === 'supabase';
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseBackend()) return null;
  if (browserClient) return browserClient;

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) return null;

  browserClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  return browserClient;
}

export async function signInWithSupabase(email: string, password: string): Promise<SupabaseUser> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Local Supabase is not configured in NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    throw new Error(error?.message || 'Supabase sign-in failed.');
  }
  return data.user;
}

export async function signUpWithSupabase(email: string, password: string): Promise<{
  user: SupabaseUser | null;
  needsConfirmation: boolean;
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Local Supabase is not configured in NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) {
    throw new Error(error.message);
  }
  return {
    user: data.user ?? null,
    needsConfirmation: !data.session,
  };
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export function subscribeToSupabaseAuth(
  callback: (user: SupabaseUser | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => {};
  }

  void client.auth.getUser().then(({ data }) => {
    callback(data.user ?? null);
  });

  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null);
  });

  return () => {
    subscription.unsubscribe();
  };
}

export type { SupabaseUser };
