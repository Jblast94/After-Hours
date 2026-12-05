import { NextResponse } from 'next/server';
import { getActiveBackendProvider, getSupabaseServerConfig } from '@/lib/supabase-server';

export async function GET() {
  const provider = getActiveBackendProvider();
  const supabaseConfigured = Boolean(getSupabaseServerConfig());
  return NextResponse.json({
    provider,
    supabaseConfigured,
  });
}
