'use client';

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { getSupabaseAccessToken, isSupabaseBackend } from '@/lib/supabase-client';
import type { CharacterCard, JournalEntry } from '@/lib/types';

const FIRESTORE_ALLOWED_VOICES = new Set(['Kore', 'Charon', 'Zephyr', 'Puck', 'Fenrir']);

function toFirestoreVoice(voice: string): string {
  return FIRESTORE_ALLOWED_VOICES.has(voice) ? voice : 'Kore';
}

async function ensureFirebaseUserProfile(uid: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        userId: uid,
        displayName: (auth.currentUser?.displayName || auth.currentUser?.email || 'Player').slice(
          0,
          100
        ),
        preferredVoice: 'Kore',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSavedCharacters(): Promise<CharacterCard[]> {
  if (isSupabaseBackend()) {
    const token = await getSupabaseAccessToken();
    if (!token) return [];
    const res = await fetch('/api/storage/characters', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { characters?: CharacterCard[] };
    return Array.isArray(data.characters) ? data.characters : [];
  }

  const uid = auth.currentUser?.uid;
  if (!uid) return [];

  const path = `users/${uid}/characters`;
  try {
    const q = query(
      collection(db, 'users', uid, 'characters'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || 'Character'),
        tagline: String(data.tagline || ''),
        description: String(data.description || ''),
        personality: String(data.personality || ''),
        firstMessage: String(data.firstMessage || ''),
        scenario: String(data.scenario || ''),
        avatarUrl: String(data.avatarUrl || ''),
        voiceName: String(data.voiceName || 'Kore'),
        relationship: 50,
        tags: Array.isArray(data.tags) ? data.tags.map(String) : ['Saved'],
        systemPrompt: typeof data.systemPrompt === 'string' ? data.systemPrompt : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCharacterCard(card: CharacterCard): Promise<boolean> {
  if (isSupabaseBackend()) {
    const token = await getSupabaseAccessToken();
    if (!token) return false;
    const res = await fetch('/api/storage/characters', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(card),
    });
    return res.ok;
  }

  const uid = auth.currentUser?.uid;
  if (!uid) return false;

  await ensureFirebaseUserProfile(uid);

  const safeId = card.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `users/${uid}/characters/${safeId}`;
  try {
    const sourceFormat = safeId.startsWith('imported-') ? 'png_v2' : 'custom';
    await setDoc(doc(db, 'users', uid, 'characters', safeId), {
      id: safeId,
      ownerId: uid,
      name: card.name.slice(0, 80) || 'Character',
      tagline: card.tagline.slice(0, 160),
      role: (card.tagline || 'Custom Persona').slice(0, 100),
      personality: card.personality.slice(0, 1200),
      description: card.description.slice(0, 2400),
      scenario: card.scenario.slice(0, 1600),
      firstMessage: card.firstMessage.slice(0, 1200),
      systemPrompt: (card.systemPrompt || card.personality || '').slice(0, 2400),
      voiceName: toFirestoreVoice(card.voiceName),
      avatarUrl: card.avatarUrl.slice(0, 240000),
      sourceFormat,
      tags: card.tags.slice(0, 8).map((t) => t.slice(0, 40)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCharacterCard(characterId: string): Promise<boolean> {
  if (isSupabaseBackend()) {
    const token = await getSupabaseAccessToken();
    if (!token) return false;
    const res = await fetch(
      `/api/storage/characters?id=${encodeURIComponent(characterId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    return res.ok;
  }

  const uid = auth.currentUser?.uid;
  if (!uid) return false;

  const path = `users/${uid}/characters/${characterId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'characters', characterId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadSavedJournalEntries(characterId?: string): Promise<JournalEntry[]> {
  if (!isSupabaseBackend()) return [];
  const token = await getSupabaseAccessToken();
  if (!token) return [];
  const queryParam = characterId ? `?characterId=${encodeURIComponent(characterId)}` : '';
  const res = await fetch(`/api/storage/journal${queryParam}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { entries?: JournalEntry[] };
  return Array.isArray(data.entries) ? data.entries : [];
}

export async function saveJournalEntry(
  entry: JournalEntry,
  characterName: string,
  transcript: { sender: string; text: string }[]
): Promise<boolean> {
  if (!isSupabaseBackend()) return false;
  const token = await getSupabaseAccessToken();
  if (!token) return false;
  const res = await fetch('/api/storage/journal', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      ...entry,
      characterName,
      transcript,
    }),
  });
  return res.ok;
}
