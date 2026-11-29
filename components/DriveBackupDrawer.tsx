'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Download,
  HardDrive,
  HardDriveUpload,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { resolveCharacterPortrait } from '@/lib/media-assets';
import { exportCharacterAsPngV2 } from '@/lib/card-codec';
import { sfx } from '@/lib/sfx';
import type { Campaign, CharacterCard, DialogueMessage, DriveFileItem } from '@/lib/types';

interface DriveBackupDrawerProps {
  open: boolean;
  user: User | null;
  driveAccessToken: string | null;
  campaign: Campaign;
  activeCharacter: CharacterCard;
  messages: DialogueMessage[];
  onClose: () => void;
  onConnectDrive: () => Promise<string | null>;
  onSignIn: () => Promise<void>;
  onRestoreCampaignBackup: (data: {
    campaign: Campaign;
    messages: DialogueMessage[];
    character?: CharacterCard;
  }) => Promise<void>;
  onImportDrivePngCard: (fileName: string, base64: string) => Promise<void>;
  onLinkDriveFolder?: (folderId: string) => void;
}

interface PendingConfirmation {
  type: 'delete' | 'overwrite';
  fileName: string;
  fileId: string;
  description: string;
  onConfirm: () => Promise<void>;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function DriveBackupDrawer({
  open,
  user,
  driveAccessToken,
  campaign,
  activeCharacter,
  messages,
  onClose,
  onConnectDrive,
  onSignIn,
  onRestoreCampaignBackup,
  onImportDrivePngCard,
  onLinkDriveFolder,
}: DriveBackupDrawerProps) {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<PendingConfirmation | null>(null);

  const fetchDriveFiles = useCallback(
    async (tokenOverride?: string | null) => {
      const token = tokenOverride ?? driveAccessToken;
      if (!token) return;
      setLoading(true);
      setStatusMessage(null);
      try {
        const res = await fetch('/api/drive', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as {
          folderId?: string;
          files?: DriveFileItem[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load Google Drive backups.');
        }
        setFiles(data.files ?? []);
        if (data.folderId && onLinkDriveFolder) {
          onLinkDriveFolder(data.folderId);
        }
      } catch (err) {
        setStatusMessage(
          err instanceof Error ? err.message : 'Unable to reach Google Drive.'
        );
      } finally {
        setLoading(false);
      }
    },
    [driveAccessToken, onLinkDriveFolder]
  );

  useEffect(() => {
    if (!open || !driveAccessToken) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/drive', {
          headers: { Authorization: `Bearer ${driveAccessToken}` },
        });
        const data = (await res.json()) as {
          folderId?: string;
          files?: DriveFileItem[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setStatusMessage(data.error || 'Could not load Google Drive backups.');
          return;
        }
        setFiles(data.files ?? []);
        if (data.folderId && onLinkDriveFolder) {
          onLinkDriveFolder(data.folderId);
        }
      } catch (err) {
        if (!cancelled) {
          setStatusMessage(
            err instanceof Error ? err.message : 'Unable to reach Google Drive.'
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, driveAccessToken, onLinkDriveFolder]);

  if (!open) return null;

  const ensureToken = async (): Promise<string | null> => {
    if (driveAccessToken) return driveAccessToken;
    const token = await onConnectDrive();
    if (token) {
      await fetchDriveFiles(token);
    }
    return token;
  };

  const executeUpload = async (
    token: string,
    fileName: string,
    mimeType: string,
    base64Content: string,
    overwriteFileId?: string
  ) => {
    setBusyAction(overwriteFileId ? 'Updating backup...' : 'Uploading to Google Drive...');
    setStatusMessage(null);
    try {
      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileName,
          mimeType,
          base64Content,
          overwriteFileId,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Upload to Google Drive failed.');
      }
      sfx.playCardImport();
      setStatusMessage(`Saved "${fileName}" to your After Hours RPG folder in Google Drive.`);
      await fetchDriveFiles(token);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Drive upload failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackupCampaign = async () => {
    const token = await ensureToken();
    if (!token) return;

    const safeTitle = campaign.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48) || 'story';
    const fileName = `story_${safeTitle}.json`;
    const archivePayload = JSON.stringify(
      {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        campaign,
        activeCharacter,
        messages,
      },
      null,
      2
    );
    const base64Content = arrayBufferToBase64(new TextEncoder().encode(archivePayload).buffer);
    const existing = files.find((f) => f.name === fileName);

    if (existing) {
      setConfirmDialog({
        type: 'overwrite',
        fileName,
        fileId: existing.id,
        description: `A backup named "${fileName}" already exists in your Google Drive folder. Overwriting it will replace its previous story snapshot.`,
        onConfirm: async () => {
          setConfirmDialog(null);
          await executeUpload(token, fileName, 'application/json', base64Content, existing.id);
        },
      });
      return;
    }

    await executeUpload(token, fileName, 'application/json', base64Content);
  };

  const handleBackupActiveCharacterPng = async () => {
    const token = await ensureToken();
    if (!token) return;

    setBusyAction('Encoding PNG V2 card...');
    try {
      const resolved = resolveCharacterPortrait(activeCharacter.avatarUrl);
      const src =
        typeof resolved === 'string'
          ? resolved
          : resolved && typeof resolved === 'object' && 'src' in resolved
            ? resolved.src
            : null;
      const pngBlob = await exportCharacterAsPngV2(activeCharacter, src);
      const base64Content = arrayBufferToBase64(await pngBlob.arrayBuffer());
      const safeName =
        activeCharacter.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48) || 'character';
      const fileName = `card_${safeName}.png`;
      setBusyAction(null);

      const existing = files.find((f) => f.name === fileName);
      if (existing) {
        setConfirmDialog({
          type: 'overwrite',
          fileName,
          fileId: existing.id,
          description: `A character card named "${fileName}" already exists in Google Drive. Overwriting it will replace the existing PNG file.`,
          onConfirm: async () => {
            setConfirmDialog(null);
            await executeUpload(token, fileName, 'image/png', base64Content, existing.id);
          },
        });
        return;
      }

      await executeUpload(token, fileName, 'image/png', base64Content);
    } catch (err) {
      setBusyAction(null);
      setStatusMessage(err instanceof Error ? err.message : 'Unable to export PNG card.');
    }
  };

  const handleRestoreFile = async (file: DriveFileItem) => {
    const token = await ensureToken();
    if (!token) return;
    setBusyAction(`Restoring ${file.name}...`);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/drive?fileId=${encodeURIComponent(file.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        name: string;
        mimeType: string;
        base64: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not download file from Google Drive.');
      }

      if (file.name.toLowerCase().endsWith('.png') || file.mimeType === 'image/png') {
        await onImportDrivePngCard(file.name, data.base64);
        sfx.playCardImport();
        setStatusMessage(`Imported PNG character card "${file.name}" into your Character Vault.`);
      } else {
        const binary = atob(data.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const jsonText = new TextDecoder('utf-8').decode(bytes);
        const parsed = JSON.parse(jsonText) as {
          campaign?: Campaign;
          messages?: DialogueMessage[];
          activeCharacter?: CharacterCard;
        };
        if (!parsed.campaign) {
          throw new Error('This JSON file is not a valid After Hours story archive.');
        }
        await onRestoreCampaignBackup({
          campaign: parsed.campaign,
          messages: parsed.messages ?? [],
          character: parsed.activeCharacter,
        });
        sfx.playSceneShift();
        setStatusMessage(`Restored story "${parsed.campaign.title}" from Google Drive.`);
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const requestDeleteFile = (file: DriveFileItem) => {
    setConfirmDialog({
      type: 'delete',
      fileName: file.name,
      fileId: file.id,
      description: `Permanently delete "${file.name}" from your Google Drive "After Hours RPG" folder? This cannot be undone.`,
      onConfirm: async () => {
        setConfirmDialog(null);
        const token = await ensureToken();
        if (!token) return;
        setBusyAction(`Deleting ${file.name}...`);
        try {
          const res = await fetch(`/api/drive?fileId=${encodeURIComponent(file.id)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) {
            const err = (await res.json()) as { error?: string };
            throw new Error(err.error || 'Could not delete Drive file.');
          }
          sfx.playTap();
          setStatusMessage(`Deleted "${file.name}" from Google Drive.`);
          await fetchDriveFiles(token);
        } catch (err) {
          setStatusMessage(err instanceof Error ? err.message : 'Delete failed.');
        } finally {
          setBusyAction(null);
        }
      },
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/55">
      <div
        className="w-full max-w-lg h-full bg-[#14161C] border-l border-white/10 flex flex-col shadow-2xl"
        role="dialog"
        aria-label="Cloud Sync and Google Drive Backup"
      >
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4F1EA]">
              Cloud Sync &amp; Drive Backup
            </h2>
            <p className="text-xs text-[#A1A4AE]">
              Automatic Firestore saves plus optional Google Drive archive storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup drawer"
            className="p-2 rounded-lg text-[#A1A4AE] hover:text-[#F4F1EA] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Cloud Sync Section */}
          <div className="p-4 rounded-xl bg-[#181A20] border border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-[#F4F1EA]">
                <Cloud className="w-4 h-4 text-[#5FA882]" />
                <span>Cloud Persistence</span>
              </div>
              <span className="text-xs font-mono text-[#A1A4AE]">
                {user ? 'Synced' : 'Local Only'}
              </span>
            </div>

            {user ? (
              <p className="text-xs text-[#D5D2CA] leading-relaxed">
                Signed in as <span className="text-[#F4F1EA] font-medium">{user.email}</span>. Your custom characters, active campaign, relationship state, and dialogue turns sync automatically across sessions.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#A1A4AE] leading-relaxed">
                  Sign in with Google to persist your character roster and story progress to the cloud.
                </p>
                <GoogleSignInButton onClick={() => void onSignIn()} label="Sign in with Google" />
              </div>
            )}
          </div>

          {/* Google Drive Backup Section */}
          <div className="p-4 rounded-xl bg-[#181A20] border border-white/10 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-[#F4F1EA]">
                <HardDrive className="w-4 h-4 text-[#D98A3C]" />
                <span>Google Drive Storage</span>
              </div>
              <span className="text-xs font-mono text-[#A1A4AE]">
                {driveAccessToken ? 'Connected' : 'Optional'}
              </span>
            </div>

            <p className="text-xs text-[#A1A4AE] leading-relaxed">
              Back up lossless full-resolution PNG V2 character cards and complete story JSON archives to an <span className="text-[#E6E3DC]">After Hours RPG</span> folder in your Google Drive. Only files created by this app are accessed.
            </p>

            {!driveAccessToken ? (
              <GoogleSignInButton
                onClick={() => void ensureToken()}
                label="Connect Google Drive"
              />
            ) : (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleBackupCampaign()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-xs font-semibold hover:bg-[#E59B50] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <HardDriveUpload className="w-3.5 h-3.5" />
                  <span>Back Up Story (JSON)</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleBackupActiveCharacterPng()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0E0F12] border border-white/15 text-xs font-medium text-[#F4F1EA] hover:border-white/30 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <HardDriveUpload className="w-3.5 h-3.5 text-[#D98A3C]" />
                  <span>Back Up {activeCharacter.name} (PNG)</span>
                </button>
              </div>
            )}
          </div>

          {(busyAction || statusMessage) && (
            <div className="px-4 py-2.5 rounded-lg bg-[#1E212B] border border-[#D98A3C]/35 text-xs text-[#F4F1EA]">
              {busyAction || statusMessage}
            </div>
          )}

          {/* Drive File List */}
          {driveAccessToken && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#A1A4AE]">
                  After Hours RPG Folder ({files.length})
                </span>
                <button
                  type="button"
                  onClick={() => void fetchDriveFiles()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 text-xs text-[#A1A4AE] hover:text-[#F4F1EA] cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {files.length === 0 ? (
                <p className="text-xs text-[#A1A4AE] py-4">
                  No backups saved in Google Drive yet. Back up your current story or active character card above.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {files.map((file) => (
                    <li
                      key={file.id}
                      className="p-3.5 rounded-lg bg-[#181A20] border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F4F1EA] truncate">
                          {file.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#7C808D]">
                          {file.modifiedTime
                            ? new Date(file.modifiedTime).toLocaleDateString()
                            : 'Saved'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => void handleRestoreFile(file)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0E0F12] border border-white/12 text-xs text-[#F4F1EA] hover:border-[#D98A3C] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {file.name.toLowerCase().endsWith('.png') ? 'Import' : 'Restore'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => requestDeleteFile(file)}
                          aria-label={`Delete ${file.name} from Drive`}
                          className="p-1.5 rounded-md text-[#A1A4AE] hover:text-[#C85A5A] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mandatory User Confirmation Dialog for Destructive / Overwrite Drive Operations */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm Google Drive change"
            className="w-full max-w-md rounded-xl bg-[#181A20] border border-white/15 p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#D98A3C] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#F4F1EA]">
                  {confirmDialog.type === 'delete'
                    ? 'Delete File from Google Drive?'
                    : 'Overwrite Existing Backup?'}
                </h3>
                <p className="text-sm text-[#D5D2CA] leading-relaxed">
                  {confirmDialog.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#A1A4AE] hover:text-[#F4F1EA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDialog.onConfirm()}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  confirmDialog.type === 'delete'
                    ? 'bg-[#C85A5A] text-white hover:bg-[#D66A6A]'
                    : 'bg-[#D98A3C] text-[#0E0F12] hover:bg-[#E59B50]'
                }`}
              >
                {confirmDialog.type === 'delete' ? 'Delete File' : 'Confirm Overwrite'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
