'use client';

import { useState, useEffect, useCallback } from 'react';
import { CharacterCard, GameScene } from '@/lib/types';
import { PRESET_CHARACTERS, PRESET_SCENES } from '@/lib/presets';
import { User, subscribeToAuth, testFirestoreConnection } from '@/lib/firebase';
import { saveCharacterCard } from '@/lib/storage';
import { TitleScreen } from '@/components/TitleScreen';
import { StoryArchitectView } from '@/components/StoryArchitectView';
import { LiveDramaStage } from '@/components/LiveDramaStage';
import { CharacterVaultDrawer } from '@/components/CharacterVaultDrawer';
import { TranscriptJournalDrawer } from '@/components/TranscriptJournalDrawer';
import { DriveBackupDrawer } from '@/components/DriveBackupDrawer';
import { PauseModal } from '@/components/PauseModal';
import { ErrorBoundary } from '@/components/ErrorBoundary';

type AppView = 'title' | 'architect' | 'stage';

export default function Page() {
  const [view, setView] = useState<AppView>('title');
  const [user, setUser] = useState<User | null>(null);
  const [activeCharacter, setActiveCharacter] = useState<CharacterCard>(PRESET_CHARACTERS[0]);
  const [activeScene, setActiveScene] = useState<GameScene>(PRESET_SCENES[0]);
  const [liveTranscript, setLiveTranscript] = useState<{ sender: string; text: string }[]>([]);

  // Modals
  const [vaultOpen, setVaultOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = subscribeToAuth((u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  const handleSelectCharacter = useCallback((char: CharacterCard, scene: GameScene) => {
    setActiveCharacter(char);
    setActiveScene(scene);
    setLiveTranscript([{ sender: char.name, text: char.firstMessage }]);
    setView('stage');
  }, []);

  const handleCharacterCreated = useCallback(
    (char: CharacterCard, scene: GameScene) => {
      void saveCharacterCard(char).catch(() => {});
      handleSelectCharacter(char, scene);
    },
    [handleSelectCharacter]
  );

  const handleTranscriptChange = useCallback((entries: { sender: string; text: string }[]) => {
    setLiveTranscript(entries);
  }, []);

  return (
    <ErrorBoundary>
      <main className="min-h-screen bg-zinc-950 text-zinc-100">
        {view === 'title' && (
          <TitleScreen
            user={user}
            onUserChange={setUser}
            onSelectCharacter={handleSelectCharacter}
            onOpenArchitect={() => setView('architect')}
            onOpenVault={() => setVaultOpen(true)}
            onOpenDriveBackup={() => setDriveOpen(true)}
          />
        )}

        {view === 'architect' && (
          <StoryArchitectView
            onBack={() => setView('title')}
            onCharacterCreated={handleCharacterCreated}
          />
        )}

        {view === 'stage' && (
          <LiveDramaStage
            character={activeCharacter}
            scene={activeScene}
            onBack={() => setView('title')}
            onOpenJournal={() => setJournalOpen(true)}
            onOpenPause={() => setPauseOpen(true)}
            onTranscriptChange={handleTranscriptChange}
          />
        )}

        {/* Drawers & Modals */}
        <CharacterVaultDrawer
          isOpen={vaultOpen}
          onClose={() => setVaultOpen(false)}
          onSelectCharacter={(char, scene) => handleSelectCharacter(char, scene)}
        />

        <TranscriptJournalDrawer
          isOpen={journalOpen}
          onClose={() => setJournalOpen(false)}
          transcript={liveTranscript}
          character={activeCharacter}
        />

        <DriveBackupDrawer
          isOpen={driveOpen}
          onClose={() => setDriveOpen(false)}
          user={user}
          character={activeCharacter}
          scene={activeScene}
          transcript={liveTranscript}
        />

        <PauseModal
          isOpen={pauseOpen}
          onClose={() => setPauseOpen(false)}
          onOpenJournal={() => setJournalOpen(true)}
          onReturnTitle={() => {
            setPauseOpen(false);
            setView('title');
          }}
        />
      </main>
    </ErrorBoundary>
  );
}
