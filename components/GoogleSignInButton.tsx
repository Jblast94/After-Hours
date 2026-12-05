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

  const handleLogin = async () => {
    sfx.playClick();
    setLoading(true);
    try {
      const u = await signInWithGoogle();
      onUserChange(u);
      sfx.playChime();
    } catch (err) {
      console.error('Login error:', err);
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
        <img src={user.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200'} alt={user.displayName || 'User'} className="w-7 h-7 rounded-full object-cover border border-rose-500/40" />
        <span className="text-sm font-medium text-zinc-200 hidden sm:inline">{user.displayName || 'Traveler'}</span>
        <button onClick={handleLogout} className="text-zinc-400 hover:text-rose-400 transition ml-2" title="Sign out">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={handleLogin}
      disabled={loading}
      className="flex items-center gap-2 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white px-5 py-2.5 rounded-full font-medium shadow-lg shadow-rose-900/30 transition transform active:scale-95 disabled:opacity-50"
    >
      <Cloud className="w-4 h-4" />
      <span>{loading ? 'Connecting...' : 'Sign in for Cloud Sync'}</span>
    </button>
  );
}
