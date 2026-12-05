'use client';

import { useState, useEffect } from 'react';
import { signInWithGoogle, logOutUser, User } from '@/lib/firebase';
import {
  isSupabaseBackend,
  signInWithSupabase,
  signUpWithSupabase,
  signOutSupabase,
  subscribeToSupabaseAuth,
  type SupabaseUser,
} from '@/lib/supabase-client';
import { sfx } from '@/lib/sfx';
import { User as UserIcon, LogOut, Cloud, Database, X } from 'lucide-react';

interface Props {
  user: User | null;
  onUserChange: (user: User | null) => void;
}

export function GoogleSignInButton({ user, onUserChange }: Props) {
  const supabaseMode = isSupabaseBackend();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Local Supabase Auth state
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseMode) return;
    return subscribeToSupabaseAuth((u) => {
      setSupabaseUser(u);
    });
  }, [supabaseMode]);

  const handleGoogleLogin = async () => {
    sfx.playClick();
    setLoading(true);
    setError(null);
    try {
      const u = await signInWithGoogle();
      onUserChange(u);
      sfx.playChime();
    } catch (err) {
      console.error('Login error:', err);
      setError('Sign-in cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogout = async () => {
    sfx.playClick();
    await logOutUser();
    onUserChange(null);
  };

  const handleSupabaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    sfx.playClick();
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      if (authMode === 'signin') {
        const u = await signInWithSupabase(email.trim(), password);
        setSupabaseUser(u);
        setModalOpen(false);
        setPassword('');
        sfx.playChime();
      } else {
        const res = await signUpWithSupabase(email.trim(), password);
        if (res.needsConfirmation) {
          setStatusMessage('Account created. Check your local Inbucket mailbox (port 54324) to confirm, then sign in.');
        } else {
          setSupabaseUser(res.user);
          setModalOpen(false);
          setPassword('');
          sfx.playChime();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Supabase authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSupabaseLogout = async () => {
    sfx.playClick();
    await signOutSupabase();
    setSupabaseUser(null);
  };

  if (supabaseMode) {
    if (supabaseUser) {
      return (
        <div className="flex items-center gap-3 bg-zinc-900/80 border border-emerald-500/30 px-4 py-2 rounded-full backdrop-blur-md">
          <div className="w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
            <Database className="w-3.5 h-3.5" />
          </div>
          <span className="text-sm font-medium text-zinc-200 hidden sm:inline">
            {supabaseUser.email || 'Local Account'}
          </span>
          <button
            onClick={handleSupabaseLogout}
            className="text-zinc-400 hover:text-rose-400 transition ml-1"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      );
    }

    return (
      <>
        <button
          onClick={() => {
            sfx.playClick();
            setError(null);
            setStatusMessage(null);
            setModalOpen(true);
          }}
          className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-5 py-2.5 rounded-full font-medium shadow-lg shadow-emerald-900/30 transition transform active:scale-95"
        >
          <Database className="w-4 h-4" />
          <span>Sign in (Local Supabase)</span>
        </button>

        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
            <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-7 shadow-2xl text-left">
              <div className="flex items-center justify-between pb-4 border-b border-zinc-800 mb-5">
                <div className="flex items-center gap-2.5">
                  <Database className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-bold text-base text-white">
                    {authMode === 'signin' ? 'Sign In to Local Supabase' : 'Create Local Account'}
                  </h3>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="text-zinc-400 hover:text-white transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSupabaseSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@localhost.local"
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500 text-zinc-100 px-3.5 py-2.5 rounded-xl text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500 text-zinc-100 px-3.5 py-2.5 rounded-xl text-sm outline-none"
                  />
                </div>

                {error && <p className="text-xs text-rose-400">{error}</p>}
                {statusMessage && <p className="text-xs text-emerald-400">{statusMessage}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 rounded-xl text-sm font-semibold transition disabled:opacity-50"
                >
                  {loading
                    ? 'Connecting...'
                    : authMode === 'signin'
                      ? 'Sign In'
                      : 'Create Account'}
                </button>
              </form>

              <div className="mt-4 pt-4 border-t border-zinc-800 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStatusMessage(null);
                    setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
                  }}
                  className="text-xs text-zinc-400 hover:text-emerald-400 transition"
                >
                  {authMode === 'signin'
                    ? 'Need an account on this local server? Sign up'
                    : 'Already have a local account? Sign in'}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  if (user) {
    return (
      <div className="flex items-center gap-3 bg-zinc-900/80 border border-zinc-800 px-4 py-2 rounded-full backdrop-blur-md">
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'User'}
            className="w-7 h-7 rounded-full object-cover border border-rose-500/40"
          />
        ) : (
          <div className="w-7 h-7 rounded-full bg-zinc-800 border border-rose-500/40 flex items-center justify-center text-zinc-300">
            <UserIcon className="w-4 h-4" />
          </div>
        )}
        <span className="text-sm font-medium text-zinc-200 hidden sm:inline">
          {user.displayName || user.email || 'Player'}
        </span>
        <button onClick={handleGoogleLogout} className="text-zinc-400 hover:text-rose-400 transition ml-1" title="Sign out">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={handleGoogleLogin}
        disabled={loading}
        className="flex items-center gap-2 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white px-5 py-2.5 rounded-full font-medium shadow-lg shadow-rose-900/30 transition transform active:scale-95 disabled:opacity-50"
      >
        <Cloud className="w-4 h-4" />
        <span>{loading ? 'Connecting...' : 'Sign in for Cloud Sync'}</span>
      </button>
      {error && <span className="text-[11px] text-rose-400">{error}</span>}
    </div>
  );
}
