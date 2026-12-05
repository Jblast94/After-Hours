'use client';

import { useState } from 'react';
import { signInWithGoogle, logOutUser, User } from '@/lib/firebase';
import { sfx } from '@/lib/sfx';
import { User as UserIcon, LogOut, Cloud } from 'lucide-react';

interface Props {
  user: User | null;
  onUserChange: (user: User | null) => void;
}

export function GoogleSignInButton({ user, onUserChange }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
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

  const handleLogout = async () => {
    sfx.playClick();
    await logOutUser();
    onUserChange(null);
  };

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
        <button onClick={handleLogout} className="text-zinc-400 hover:text-rose-400 transition ml-1" title="Sign out">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={handleLogin}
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
