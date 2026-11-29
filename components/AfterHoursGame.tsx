'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  PRECONFIGURED_CHARACTERS,
  createDefaultCampaign,
} from '@/lib/presets';
import {
  appendCampaignMessage,
  deleteUserCharacter,
  ensureUserProfile,
  linkCharacterDriveFile,
  listCampaignMessages,
  listUserCampaigns,
  listUserCharacters,
  saveUserCampaign,
  saveUserCharacter,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuth,
  testFirestoreConnection,
  updateUserDriveFolder,
} from '@/lib/firebase';
import {
  exportCharacterAsPngV2,
  parseUploadedCharacterFile,
} from '@/lib/card-codec';
import { resolveCharacterPortrait } from '@/lib/media-assets';
import { sfx } from '@/lib/sfx';
import {
  FIELD_LIMITS,
  sanitizeId,
  truncateStr,
  type ActiveDrawer,
  type Campaign,
  type CharacterCard,
  type DialogueMessage,
  type GamePhase,
} from '@/lib/types';
import type { LiveToolCall } from '@/hooks/use-live-session';
import { TitleScreen } from './TitleScreen';
import { StoryArchitectView } from './StoryArchitectView';
import {
  LiveDramaStage,
  buildRelationshipUpdateFromArgs,
  buildSceneUpdateFromArgs,
} from './LiveDramaStage';
import { CharacterVaultDrawer } from './CharacterVaultDrawer';
import { TranscriptJournalDrawer } from './TranscriptJournalDrawer';
import { DriveBackupDrawer } from './DriveBackupDrawer';
import { PauseModal } from './PauseModal';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function AfterHoursGame() {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);

  const [customCharacters, setCustomCharacters] = useState<CharacterCard[]>([]);
  const [savedCampaigns, setSavedCampaigns] = useState<Campaign[]>([]);
  const [campaign, setCampaign] = useState<Campaign>(() => createDefaultCampaign('local'));
  const [messages, setMessages] = useState<DialogueMessage[]>([]);
  const [sendingText, setSendingText] = useState(false);
  const [commandBanner, setCommandBanner] = useState<string | null>(null);

  const roster = useMemo(() => {
    const map = new Map<string, CharacterCard>();
    for (const preset of PRECONFIGURED_CHARACTERS) {
      map.set(preset.id, preset);
    }
    for (const custom of customCharacters) {
      map.set(custom.id, custom);
    }
    return Array.from(map.values());
  }, [customCharacters]);

  const activeCharacter = useMemo(
    () => roster.find((c) => c.id === campaign.activeCharacterId) ?? roster[0],
    [roster, campaign.activeCharacterId]
  );

  const campaignRef = useRef(campaign);
  const rosterRef = useRef(roster);
  const activeCharRef = useRef(activeCharacter);
  const userRef = useRef(user);

  useEffect(() => {
    campaignRef.current = campaign;
  }, [campaign]);
  useEffect(() => {
    rosterRef.current = roster;
  }, [roster]);
  useEffect(() => {
    activeCharRef.current = activeCharacter;
  }, [activeCharacter]);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const showBanner = useCallback((text: string) => {
    setCommandBanner(text);
  }, []);

  // Validate Firestore connectivity once on boot + subscribe to Firebase Auth
  useEffect(() => {
    void testFirestoreConnection();

    const unsub = subscribeToAuth(async (authedUser, token) => {
      setUser(authedUser);
      setDriveAccessToken(token);
      if (!authedUser) {
        setCustomCharacters([]);
        setSavedCampaigns([]);
        return;
      }

      try {
        await ensureUserProfile(authedUser);
        const [chars, camps] = await Promise.all([
          listUserCharacters(authedUser.uid),
          listUserCampaigns(authedUser.uid),
        ]);
        setCustomCharacters(chars);
        setSavedCampaigns(camps);
      } catch (err) {
        console.error('Failed to hydrate cloud data:', err);
      }
    });

    return () => unsub();
  }, []);

  const persistCampaign = useCallback(async (nextCampaign: Campaign) => {
    const authed = userRef.current;
    if (!authed) return;
    try {
      const saved = await saveUserCampaign(authed.uid, nextCampaign);
      setSavedCampaigns((prev) => {
        const filtered = prev.filter((c) => c.id !== saved.id);
        return [saved, ...filtered];
      });
    } catch (err) {
      console.error('Could not sync campaign to Firestore:', err);
    }
  }, []);

  const handleUpdateCampaign = useCallback(
    (updater: (prev: Campaign) => Campaign) => {
      setCampaign((prev) => {
        const updated = updater(prev);
        if (phase === 'PLAYING' && userRef.current) {
          void persistCampaign(updated);
        }
        return updated;
      });
    },
    [persistCampaign, phase]
  );

  const handleAppendMessage = useCallback(
    (
      speaker: 'user' | 'character' | 'director',
      speakerName: string,
      characterId: string,
      modality: 'voice' | 'text' | 'command',
      content: string
    ) => {
      const trimmed = truncateStr(content, FIELD_LIMITS.MESSAGE_CONTENT);
      if (!trimmed) return;
      const msg: DialogueMessage = {
        id: sanitizeId(`msg_${Date.now()}_${Math.floor(Math.random() * 1000)}`, 'msg'),
        ownerId: userRef.current?.uid ?? 'local',
        campaignId: campaignRef.current.id,
        speaker,
        speakerName,
        characterId,
        modality,
        content: trimmed,
        createdAtIso: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, msg]);

      if (userRef.current) {
        void appendCampaignMessage(userRef.current.uid, campaignRef.current.id, msg).catch(
          (err) => console.error('Failed to append message:', err)
        );
      }
    },
    []
  );

  const handleSignIn = useCallback(async () => {
    setAuthLoading(true);
    try {
      const { user: authed, driveAccessToken: token } = await signInWithGoogleAccount(false);
      setUser(authed);
      if (token) setDriveAccessToken(token);
      await ensureUserProfile(authed);
      const [chars, camps] = await Promise.all([
        listUserCharacters(authed.uid),
        listUserCampaigns(authed.uid),
      ]);
      setCustomCharacters(chars);
      setSavedCampaigns(camps);
      sfx.playCardImport();
    } catch (err) {
      console.error('Google Sign-In failed:', err);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleConnectDrive = useCallback(async (): Promise<string | null> => {
    setAuthLoading(true);
    try {
      const { user: authed, driveAccessToken: token } = await signInWithGoogleAccount(true);
      setUser(authed);
      setDriveAccessToken(token);
      await ensureUserProfile(authed);
      sfx.playCardImport();
      return token;
    } catch (err) {
      console.error('Google Drive authorization failed:', err);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
    setUser(null);
    setDriveAccessToken(null);
    setCustomCharacters([]);
    setSavedCampaigns([]);
    sfx.playTap();
  }, []);

  const handleToggleSfx = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      sfx.setMuted(next);
      if (!next) sfx.playTap();
      return next;
    });
  }, []);

  const handleStartNewStory = useCallback(() => {
    sfx.playSceneShift();
    const fresh = createDefaultCampaign(userRef.current?.uid ?? 'local');
    setCampaign(fresh);
    setMessages([]);
    setActiveDrawer('none');
    setPhase('ASSISTANT_SETUP');
  }, []);

  const handleContinueCampaign = useCallback(async (existing: Campaign) => {
    sfx.playSceneShift();
    setCampaign(existing);
    setActiveDrawer('none');
    if (userRef.current) {
      try {
        const loadedMsgs = await listCampaignMessages(userRef.current.uid, existing.id);
        setMessages(loadedMsgs);
      } catch {
        setMessages([]);
      }
    }
    setPhase('PLAYING');
  }, []);

  const handleLaunchStory = useCallback(async () => {
    const current = campaignRef.current;
    const starterChar =
      rosterRef.current.find((c) => c.id === current.activeCharacterId) ?? rosterRef.current[0];

    const normalizedCampaign: Campaign = {
      ...current,
      ownerId: userRef.current?.uid ?? 'local',
      activeCharacterId: starterChar.id,
    };
    setCampaign(normalizedCampaign);

    if (userRef.current) {
      await persistCampaign(normalizedCampaign);
    }

    const openingLine = starterChar.firstMessage;
    const openingMsg: DialogueMessage = {
      id: sanitizeId(`msg_open_${Date.now()}`, 'msg'),
      ownerId: userRef.current?.uid ?? 'local',
      campaignId: normalizedCampaign.id,
      speaker: 'character',
      speakerName: starterChar.name,
      characterId: starterChar.id,
      modality: 'text',
      content: openingLine,
      createdAtIso: new Date().toISOString(),
    };
    setMessages([openingMsg]);
    if (userRef.current) {
      void appendCampaignMessage(userRef.current.uid, normalizedCampaign.id, openingMsg).catch(
        () => {}
      );
    }

    setPhase('PLAYING');
  }, [persistCampaign]);

  const handleSaveCharacter = useCallback(async (char: CharacterCard) => {
    const authed = userRef.current;
    const savedChar = authed
      ? await saveUserCharacter(authed.uid, char)
      : { ...char, ownerId: 'local' };

    setCustomCharacters((prev) => {
      const filtered = prev.filter((c) => c.id !== savedChar.id);
      return [savedChar, ...filtered];
    });
  }, []);

  const handleDeleteCharacter = useCallback(async (characterId: string) => {
    const authed = userRef.current;
    if (authed) {
      await deleteUserCharacter(authed.uid, characterId);
    }
    setCustomCharacters((prev) => prev.filter((c) => c.id !== characterId));
    sfx.playTap();
  }, []);

  const handleBackupCharacterToDrive = useCallback(
    async (char: CharacterCard) => {
      let token = driveAccessToken;
      if (!token) {
        token = await handleConnectDrive();
      }
      if (!token) return;
      try {
        const resolved = resolveCharacterPortrait(char.avatarUrl);
        const src =
          typeof resolved === 'string'
            ? resolved
            : resolved && typeof resolved === 'object' && 'src' in resolved
              ? resolved.src
              : null;
        const pngBlob = await exportCharacterAsPngV2(char, src);
        const base64Content = arrayBufferToBase64(await pngBlob.arrayBuffer());
        const fileName = `card_${char.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}.png`;
        const res = await fetch('/api/drive', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fileName,
            mimeType: 'image/png',
            base64Content,
          }),
        });
        const data = (await res.json()) as { file?: { id: string }; error?: string };
        if (!res.ok) throw new Error(data.error || 'Drive upload failed');
        if (data.file?.id && userRef.current && char.sourceFormat !== 'preconfigured') {
          await linkCharacterDriveFile(userRef.current.uid, char.id, data.file.id);
        }
        sfx.playCardImport();
        showBanner(`Backed up ${char.name} (PNG V2) to Google Drive.`);
      } catch (err) {
        showBanner(err instanceof Error ? err.message : 'Google Drive upload failed.');
      }
    },
    [driveAccessToken, handleConnectDrive, showBanner]
  );

  /** Unified execution handler for natural voice commands (Live API) & text tool calls */
  const handleApplyRoleplayToolCalls = useCallback(
    async (calls: LiveToolCall[]) => {
      const responses: Array<{ id: string; name: string; response: Record<string, unknown> }> = [];

      for (const call of calls) {
        const args = call.args ?? {};

        if (call.name === 'change_scene') {
          let nextTitle = '';
          handleUpdateCampaign((prev) => {
            const updated = buildSceneUpdateFromArgs(prev, args);
            nextTitle = updated.sceneTitle;
            return updated;
          });
          sfx.playSceneShift();
          const note = `Scene shifted to ${nextTitle || String(args.sceneTitle ?? 'a new location')}.`;
          showBanner(note);
          handleAppendMessage('director', 'Scene', activeCharRef.current.id, 'command', note);
          responses.push({
            id: call.id,
            name: call.name,
            response: { sceneChanged: true, sceneTitle: nextTitle },
          });
        } else if (call.name === 'update_relationship') {
          const tensionDelta = Number(args.tensionDelta ?? 0) || 0;
          handleUpdateCampaign((prev) => buildRelationshipUpdateFromArgs(prev, args));
          if (tensionDelta > 4) {
            sfx.playTensionShift();
          } else {
            sfx.playCommandConfirm();
          }
          const reason = String(args.reason ?? 'Relationship dynamic shifted.');
          showBanner(reason);
          responses.push({
            id: call.id,
            name: call.name,
            response: { relationshipUpdated: true },
          });
        } else if (call.name === 'switch_character') {
          const requested = String(args.characterName ?? '').toLowerCase();
          const target = rosterRef.current.find(
            (c) =>
              c.name.toLowerCase().includes(requested) ||
              requested.includes(c.name.toLowerCase())
          );
          if (target) {
            handleUpdateCampaign((prev) => ({ ...prev, activeCharacterId: target.id }));
            sfx.playSceneShift();
            const note =
              String(args.entranceNote ?? '') || `${target.name} enters the scene.`;
            showBanner(`${target.name} is now in the scene.`);
            handleAppendMessage('director', 'Cast', target.id, 'command', note);
            responses.push({
              id: call.id,
              name: call.name,
              response: { switchedTo: target.name, voiceName: target.voiceName },
            });
          } else {
            responses.push({
              id: call.id,
              name: call.name,
              response: {
                error: `No character named "${String(args.characterName ?? '')}" in the cast roster.`,
              },
            });
          }
        } else if (call.name === 'record_journal_entry') {
          const entryText = truncateStr(String(args.entry ?? ''), FIELD_LIMITS.JOURNAL_TEXT);
          if (entryText) {
            handleUpdateCampaign((prev) => ({
              ...prev,
              journal: [
                ...prev.journal.slice(-(FIELD_LIMITS.JOURNAL_MAX_ITEMS - 1)),
                {
                  id: `beat_${Date.now()}`,
                  text: entryText,
                  createdAt: new Date().toISOString(),
                },
              ],
            }));
            sfx.playCommandConfirm();
            showBanner('Saved beat to Story Journal.');
            responses.push({ id: call.id, name: call.name, response: { logged: true } });
          } else {
            responses.push({ id: call.id, name: call.name, response: { logged: false } });
          }
        } else if (call.name === 'open_panel') {
          const rawPanel = String(args.panel ?? 'none') as ActiveDrawer;
          const validPanels: ActiveDrawer[] = [
            'none',
            'transcript',
            'vault',
            'journal',
            'backup',
            'commands',
          ];
          const panel = validPanels.includes(rawPanel) ? rawPanel : 'none';
          setActiveDrawer(panel);
          sfx.playTap();
          showBanner(panel === 'none' ? 'Closed panel.' : `Opened ${panel}.`);
          responses.push({ id: call.id, name: call.name, response: { panel } });
        } else {
          responses.push({ id: call.id, name: call.name, response: { ok: true } });
        }
      }

      return responses;
    },
    [handleAppendMessage, handleUpdateCampaign, showBanner]
  );

  const handleSendTextTurn = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || sendingText) return;

      const currentCampaign = campaignRef.current;
      const currentChar = activeCharRef.current;
      handleAppendMessage(
        'user',
        currentCampaign.protagonistName,
        currentChar.id,
        'text',
        trimmed
      );
      setSendingText(true);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            character: currentChar,
            campaign: currentCampaign,
            rosterNames: rosterRef.current.map((c) => c.name),
            history: messages,
          }),
        });
        const data = (await res.json()) as {
          text?: string;
          toolCalls?: LiveToolCall[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Character could not reply right now.');
        }

        if (data.toolCalls && data.toolCalls.length > 0) {
          await handleApplyRoleplayToolCalls(data.toolCalls);
        }

        if (data.text) {
          const updatedChar = activeCharRef.current;
          handleAppendMessage(
            'character',
            updatedChar.name,
            updatedChar.id,
            'text',
            data.text
          );
        }
      } catch (err) {
        showBanner(err instanceof Error ? err.message : 'Unable to send dialogue turn.');
      } finally {
        setSendingText(false);
      }
    },
    [handleAppendMessage, handleApplyRoleplayToolCalls, messages, sendingText, showBanner]
  );

  const handleAddJournalEntry = useCallback(
    (entryText: string) => {
      const cleaned = truncateStr(entryText, FIELD_LIMITS.JOURNAL_TEXT);
      if (!cleaned) return;
      handleUpdateCampaign((prev) => ({
        ...prev,
        journal: [
          ...prev.journal.slice(-(FIELD_LIMITS.JOURNAL_MAX_ITEMS - 1)),
          {
            id: `beat_${Date.now()}`,
            text: cleaned,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
    },
    [handleUpdateCampaign]
  );

  const handleRestoreCampaignBackup = useCallback(
    async (data: {
      campaign: Campaign;
      messages: DialogueMessage[];
      character?: CharacterCard;
    }) => {
      if (data.character && data.character.sourceFormat !== 'preconfigured') {
        await handleSaveCharacter(data.character);
      }
      const restored: Campaign = {
        ...data.campaign,
        id: sanitizeId(data.campaign.id || `camp_${Date.now()}`, 'camp'),
        ownerId: userRef.current?.uid ?? 'local',
        status: 'active',
      };
      setCampaign(restored);
      setMessages(data.messages ?? []);
      if (userRef.current) {
        await persistCampaign(restored);
      }
      setPhase('PLAYING');
      setActiveDrawer('none');
    },
    [handleSaveCharacter, persistCampaign]
  );

  const handleImportDrivePngCard = useCallback(
    async (fileName: string, base64: string) => {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const file = new File([bytes], fileName, { type: 'image/png' });
      const { character } = await parseUploadedCharacterFile(
        file,
        userRef.current?.uid ?? 'local'
      );
      await handleSaveCharacter(character);
    },
    [handleSaveCharacter]
  );

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#0E0F12]">
      {phase === 'TITLE_MENU' && (
        <TitleScreen
          user={user}
          authLoading={authLoading}
          savedCampaigns={savedCampaigns}
          sfxMuted={sfxMuted}
          onStartNewStory={handleStartNewStory}
          onContinueCampaign={(camp) => void handleContinueCampaign(camp)}
          onOpenVault={() => {
            sfx.playTap();
            setActiveDrawer('vault');
          }}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onToggleSfx={handleToggleSfx}
        />
      )}

      {phase === 'ASSISTANT_SETUP' && (
        <StoryArchitectView
          campaign={campaign}
          roster={roster}
          ownerId={user?.uid ?? 'local'}
          onUpdateCampaign={(updater) => setCampaign(updater)}
          onAddCharacter={(char) => void handleSaveCharacter(char)}
          onOpenVault={() => {
            sfx.playTap();
            setActiveDrawer('vault');
          }}
          onLaunchStory={() => void handleLaunchStory()}
          onBackToTitle={() => {
            sfx.playTap();
            setPhase('TITLE_MENU');
          }}
        />
      )}

      {(phase === 'PLAYING' || phase === 'PAUSED') && (
        <LiveDramaStage
          campaign={campaign}
          activeCharacter={activeCharacter}
          roster={roster}
          messages={messages}
          activeDrawer={activeDrawer}
          sfxMuted={sfxMuted}
          sendingText={sendingText}
          onSetDrawer={setActiveDrawer}
          onToggleSfx={handleToggleSfx}
          onPause={() => {
            sfx.playTap();
            setActiveDrawer('none');
            setPhase('PAUSED');
          }}
          onUpdateCampaign={handleUpdateCampaign}
          onAppendMessage={handleAppendMessage}
          onSendTextTurn={handleSendTextTurn}
          onApplyRoleplayToolCalls={handleApplyRoleplayToolCalls}
          commandBanner={commandBanner}
          onDismissBanner={() => setCommandBanner(null)}
        />
      )}

      {/* Drawers & Pause Overlay */}
      <CharacterVaultDrawer
        open={activeDrawer === 'vault'}
        roster={roster}
        activeCharacterId={activeCharacter.id}
        ownerId={user?.uid ?? 'local'}
        driveConnected={Boolean(driveAccessToken)}
        onClose={() => setActiveDrawer('none')}
        onSelectCharacter={(char) => {
          handleUpdateCampaign((prev) => ({ ...prev, activeCharacterId: char.id }));
          if (phase === 'PLAYING') {
            handleAppendMessage(
              'director',
              'Cast',
              char.id,
              'command',
              `${char.name} joined the scene.`
            );
            showBanner(`${char.name} entered the scene.`);
          }
          setActiveDrawer('none');
        }}
        onSaveCharacter={handleSaveCharacter}
        onDeleteCharacter={handleDeleteCharacter}
        onBackupCharacterToDrive={handleBackupCharacterToDrive}
      />

      <TranscriptJournalDrawer
        activeDrawer={activeDrawer}
        campaign={campaign}
        activeCharacterName={activeCharacter.name}
        messages={messages}
        sendingText={sendingText}
        onClose={() => setActiveDrawer('none')}
        onSwitchTab={(tab) => setActiveDrawer(tab)}
        onSendTextTurn={handleSendTextTurn}
        onAddJournalEntry={handleAddJournalEntry}
      />

      <DriveBackupDrawer
        open={activeDrawer === 'backup'}
        user={user}
        driveAccessToken={driveAccessToken}
        campaign={campaign}
        activeCharacter={activeCharacter}
        messages={messages}
        onClose={() => setActiveDrawer('none')}
        onConnectDrive={handleConnectDrive}
        onSignIn={handleSignIn}
        onRestoreCampaignBackup={handleRestoreCampaignBackup}
        onImportDrivePngCard={handleImportDrivePngCard}
        onLinkDriveFolder={(folderId) => {
          if (userRef.current) {
            void updateUserDriveFolder(userRef.current.uid, folderId).catch(() => {});
          }
        }}
      />

      <PauseModal
        open={phase === 'PAUSED'}
        campaign={campaign}
        messages={messages}
        onResume={() => {
          sfx.playTap();
          setPhase('PLAYING');
        }}
        onOpenBackup={() => {
          sfx.playTap();
          setPhase('PLAYING');
          setActiveDrawer('backup');
        }}
        onReturnToArchitect={() => {
          sfx.playTap();
          setPhase('ASSISTANT_SETUP');
        }}
        onExitToTitle={() => {
          sfx.playTap();
          setPhase('TITLE_MENU');
        }}
        onUpdateSummary={(summary) =>
          handleUpdateCampaign((prev) => ({
            ...prev,
            summary: truncateStr(summary, FIELD_LIMITS.SUMMARY),
          }))
        }
      />
    </div>
  );
}
