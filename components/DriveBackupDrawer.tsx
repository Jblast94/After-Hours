'use client';

import { useState } from 'react';
import {
  User,
  getDriveAccessToken,
  authorizeGoogleDrive,
  clearDriveAccessToken,
} from '@/lib/firebase';
import { CharacterCard, GameScene } from '@/lib/types';
import { sfx } from '@/lib/sfx';
import { X, ShieldCheck, CloudUpload, AlertCircle, CheckCircle2 } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  character?: CharacterCard;
  scene?: GameScene;
  transcript?: { sender: string; text: string }[];
}

export function DriveBackupDrawer({ isOpen, onClose, user, character, scene, transcript }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [successFileId, setSuccessFileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleBackup = async () => {
    if (!user) {
      setError('Please sign in with Google first to enable Google Drive backup.');
      return;
    }
    sfx.playClick();
    setUploading(true);
    setError(null);
    try {
      let token = getDriveAccessToken();
      if (!token) {
        token = await authorizeGoogleDrive();
      }

      const backupData = {
        app: 'PersonaLive RPG Studio',
        timestamp: Date.now(),
        version: '1.0.0',
        activeCharacter: character || null,
        activeScene: scene || null,
        transcript: transcript || [],
      };

      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          filename: `PersonaLive_Backup_${new Date().toISOString().slice(0, 10)}.json`,
          content: backupData,
        }),
      });

      if (res.status === 401) {
        clearDriveAccessToken();
        throw new Error('Google Drive token expired. Click Back Up again to re-authorize.');
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Backup failed');

      setSuccessFileId(data.fileId);
      sfx.playChime();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
      <div className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl overflow-hidden flex flex-col text-center">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-zinc-800 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-left">
              <h3 className="font-bold text-base text-white">Google Drive Backup</h3>
              <p className="text-xs text-zinc-400">Secure cloud backup of session data</p>
            </div>
          </div>
          <button onClick={() => { sfx.playClick(); onClose(); }} className="text-zinc-400 hover:text-white transition">
            <X className="w-6 h-6" />
          </button>
        </div>

        {!user ? (
          <div className="py-6 space-y-4">
            <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
            <p className="text-sm text-zinc-300">Sign in with your Google account on the title screen to authorize Google Drive file backup.</p>
          </div>
        ) : confirming ? (
          <div className="py-6 space-y-4">
            <h4 className="font-bold text-white text-sm">Confirm Google Drive Backup</h4>
            <p className="text-xs text-zinc-400 leading-relaxed">
              This will create a backup file in your Google Drive using the <span className="text-indigo-400 font-mono">drive.file</span> scope. Proceed?
            </p>
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                onClick={() => setConfirming(false)}
                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-5 py-2.5 rounded-xl text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                onClick={handleBackup}
                disabled={uploading}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-lg shadow-emerald-900/30 transition disabled:opacity-50"
              >
                {uploading ? 'Backing up...' : 'Yes, Back Up'}
              </button>
            </div>
          </div>
        ) : successFileId ? (
          <div className="py-6 space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <h4 className="font-bold text-white text-sm">Backup Successful!</h4>
            <p className="text-xs text-zinc-400 font-mono">File ID: {successFileId}</p>
            <button
              onClick={() => { setSuccessFileId(null); onClose(); }}
              className="bg-zinc-800 hover:bg-zinc-700 text-white px-6 py-2.5 rounded-xl text-xs font-semibold transition mt-4"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="py-6 space-y-6">
            <CloudUpload className="w-12 h-12 text-indigo-400 mx-auto animate-pulse" />
            <p className="text-xs text-zinc-300 leading-relaxed">
              Securely save your active character, scene, and session transcript directly to your Google Drive.
            </p>
            <button
              onClick={() => { sfx.playClick(); setConfirming(true); }}
              className="w-full bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white py-3 rounded-xl text-sm font-semibold shadow-xl shadow-emerald-900/30 transition"
            >
              Start Cloud Backup
            </button>
          </div>
        )}

        {error && <p className="text-xs text-rose-400 mt-4">{error}</p>}
      </div>
    </div>
  );
}
