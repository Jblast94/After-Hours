'use client';

import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '@/firebase-applet-config.json';
import {
  FIELD_LIMITS,
  VALID_TIMES_OF_DAY,
  VALID_VOICES,
  clampGauge,
  sanitizeId,
  truncateStr,
  type Campaign,
  type CharacterCard,
  type DialogueMessage,
  type JournalEntry,
  type UserProfile,
  type VoiceName,
} from './types';

// Initialize Firebase exactly once
const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Least-privilege Google Drive scope for user-approved backup & extended storage
export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

// Strictly in-memory OAuth access token cache (NEVER persisted to localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let isSigningInFlag = false;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connection validation
let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
    }
  }
}

export function getCachedDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearCachedDriveToken(): void {
  cachedDriveAccessToken = null;
}

export function subscribeToAuth(
  onUserChange: (user: User | null, driveToken: string | null) => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
      onUserChange(null, null);
      return;
    }
    if (!isSigningInFlag) {
      onUserChange(user, cachedDriveAccessToken);
    }
  });
}

/** Standard Google Sign-In for cloud sync (optionally requesting Drive scope) */
export async function signInWithGoogleAccount(
  includeDriveScope = false
): Promise<{ user: User; driveAccessToken: string | null }> {
  const provider = new GoogleAuthProvider();
  if (includeDriveScope) {
    for (const scope of DRIVE_SCOPES) {
      provider.addScope(scope);
    }
    provider.setCustomParameters({ prompt: 'consent' });
  }
  try {
    isSigningInFlag = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (includeDriveScope && credential?.accessToken) {
      cachedDriveAccessToken = credential.accessToken;
    }
    return {
      user: result.user,
      driveAccessToken: cachedDriveAccessToken,
    };
  } finally {
    isSigningInFlag = false;
  }
}

export async function signOutAccount(): Promise<void> {
  cachedDriveAccessToken = null;
  await signOut(auth);
}

// -----------------------------------------------------------------------------
// Defensive Payload Builders (Synchronized Verbatim with firebase-blueprint.json)
// -----------------------------------------------------------------------------

function sanitizeVoice(voice: string): VoiceName {
  return VALID_VOICES.includes(voice as VoiceName) ? (voice as VoiceName) : 'Kore';
}

function sanitizeTags(tags: string[]): string[] {
  return (tags || [])
    .map((t) => truncateStr(t, FIELD_LIMITS.CHAR_TAG_LENGTH))
    .filter((t) => t.length > 0)
    .slice(0, FIELD_LIMITS.CHAR_MAX_TAGS);
}

function sanitizeJournal(entries: JournalEntry[]): JournalEntry[] {
  return (entries || []).slice(-FIELD_LIMITS.JOURNAL_MAX_ITEMS).map((entry, idx) => ({
    id: truncateStr(entry.id || `beat_${idx}`, 64),
    text: truncateStr(entry.text, FIELD_LIMITS.JOURNAL_TEXT),
    createdAt: truncateStr(entry.createdAt || new Date().toISOString(), 64),
  }));
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: user.uid,
        displayName: String(data.displayName ?? user.displayName ?? 'Player'),
        preferredVoice: sanitizeVoice(String(data.preferredVoice ?? 'Kore')),
        driveFolderId: typeof data.driveFolderId === 'string' ? data.driveFolderId : undefined,
      };
    }

    const displayName = truncateStr(user.displayName || 'Player', FIELD_LIMITS.DISPLAY_NAME) || 'Player';
    await setDoc(ref, {
      userId: user.uid,
      displayName,
      preferredVoice: 'Kore',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      userId: user.uid,
      displayName,
      preferredVoice: 'Kore',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserDriveFolder(userId: string, driveFolderId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      driveFolderId: truncateStr(driveFolderId, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserCharacters(userId: string): Promise<CharacterCard[]> {
  const path = `users/${userId}/characters`;
  try {
    const q = query(
      collection(db, 'users', userId, 'characters'),
      where('ownerId', '==', userId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? userId),
        name: String(data.name ?? 'Unnamed'),
        tagline: String(data.tagline ?? ''),
        role: String(data.role ?? ''),
        personality: String(data.personality ?? ''),
        description: String(data.description ?? ''),
        scenario: String(data.scenario ?? ''),
        firstMessage: String(data.firstMessage ?? ''),
        systemPrompt: String(data.systemPrompt ?? ''),
        voiceName: sanitizeVoice(String(data.voiceName ?? 'Kore')),
        avatarUrl: String(data.avatarUrl ?? ''),
        sourceFormat: (data.sourceFormat ?? 'custom') as CharacterCard['sourceFormat'],
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        driveFileId: typeof data.driveFileId === 'string' ? data.driveFileId : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserCharacter(
  userId: string,
  character: CharacterCard
): Promise<CharacterCard> {
  const id = sanitizeId(character.id, 'char');
  const path = `users/${userId}/characters/${id}`;
  const ref = doc(db, 'users', userId, 'characters', id);

  const normalized: CharacterCard = {
    id,
    ownerId: userId,
    name: truncateStr(character.name, FIELD_LIMITS.CHAR_NAME) || 'Unnamed',
    tagline: truncateStr(character.tagline, FIELD_LIMITS.CHAR_TAGLINE),
    role: truncateStr(character.role, FIELD_LIMITS.CHAR_ROLE),
    personality: truncateStr(character.personality, FIELD_LIMITS.CHAR_PERSONALITY),
    description: truncateStr(character.description, FIELD_LIMITS.CHAR_DESCRIPTION),
    scenario: truncateStr(character.scenario, FIELD_LIMITS.CHAR_SCENARIO),
    firstMessage: truncateStr(character.firstMessage, FIELD_LIMITS.CHAR_FIRST_MESSAGE),
    systemPrompt: truncateStr(character.systemPrompt, FIELD_LIMITS.CHAR_SYSTEM_PROMPT),
    voiceName: sanitizeVoice(character.voiceName),
    avatarUrl: truncateStr(character.avatarUrl, FIELD_LIMITS.CHAR_AVATAR_URL),
    sourceFormat: character.sourceFormat,
    tags: sanitizeTags(character.tags),
    driveFileId: character.driveFileId ? truncateStr(character.driveFileId, 200) : undefined,
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        name: normalized.name,
        tagline: normalized.tagline,
        role: normalized.role,
        personality: normalized.personality,
        description: normalized.description,
        scenario: normalized.scenario,
        firstMessage: normalized.firstMessage,
        systemPrompt: normalized.systemPrompt,
        voiceName: normalized.voiceName,
        avatarUrl: normalized.avatarUrl,
        tags: normalized.tags,
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        id: normalized.id,
        ownerId: userId,
        name: normalized.name,
        tagline: normalized.tagline,
        role: normalized.role,
        personality: normalized.personality,
        description: normalized.description,
        scenario: normalized.scenario,
        firstMessage: normalized.firstMessage,
        systemPrompt: normalized.systemPrompt,
        voiceName: normalized.voiceName,
        avatarUrl: normalized.avatarUrl,
        sourceFormat: normalized.sourceFormat,
        tags: normalized.tags,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (normalized.driveFileId) {
        payload.driveFileId = normalized.driveFileId;
      }
      await setDoc(ref, payload);
    }
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function linkCharacterDriveFile(
  userId: string,
  characterId: string,
  driveFileId: string
): Promise<void> {
  const id = sanitizeId(characterId, 'char');
  const path = `users/${userId}/characters/${id}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'characters', id), {
      driveFileId: truncateStr(driveFileId, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserCharacter(userId: string, characterId: string): Promise<void> {
  const id = sanitizeId(characterId, 'char');
  const path = `users/${userId}/characters/${id}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'characters', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserCampaigns(userId: string): Promise<Campaign[]> {
  const path = `users/${userId}/campaigns`;
  try {
    const q = query(
      collection(db, 'users', userId, 'campaigns'),
      where('ownerId', '==', userId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const tod = VALID_TIMES_OF_DAY.includes(data.sceneTimeOfDay)
        ? data.sceneTimeOfDay
        : 'dusk';
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? userId),
        title: String(data.title ?? 'Untitled Story'),
        status: data.status === 'archived' ? 'archived' : 'active',
        protagonistName: String(data.protagonistName ?? 'Jordan'),
        protagonistRole: String(data.protagonistRole ?? ''),
        protagonistPremise: String(data.protagonistPremise ?? ''),
        activeCharacterId: String(data.activeCharacterId ?? 'char_elena_vance'),
        sceneId: String(data.sceneId ?? 'scene_cafe_dusk'),
        sceneTitle: String(data.sceneTitle ?? 'Mercer Street Corner Café'),
        sceneLocation: String(data.sceneLocation ?? ''),
        sceneTimeOfDay: tod,
        sceneMood: String(data.sceneMood ?? ''),
        trust: clampGauge(Number(data.trust ?? 50)),
        warmth: clampGauge(Number(data.warmth ?? 50)),
        tension: clampGauge(Number(data.tension ?? 30)),
        summary: String(data.summary ?? ''),
        journal: Array.isArray(data.journal) ? sanitizeJournal(data.journal) : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserCampaign(userId: string, campaign: Campaign): Promise<Campaign> {
  const id = sanitizeId(campaign.id, 'camp');
  const path = `users/${userId}/campaigns/${id}`;
  const ref = doc(db, 'users', userId, 'campaigns', id);

  const normalized: Campaign = {
    ...campaign,
    id,
    ownerId: userId,
    title: truncateStr(campaign.title, FIELD_LIMITS.CAMPAIGN_TITLE) || 'After Hours',
    status: campaign.status === 'archived' ? 'archived' : 'active',
    protagonistName: truncateStr(campaign.protagonistName, FIELD_LIMITS.PROTAGONIST_NAME) || 'Jordan',
    protagonistRole: truncateStr(campaign.protagonistRole, FIELD_LIMITS.PROTAGONIST_ROLE),
    protagonistPremise: truncateStr(campaign.protagonistPremise, FIELD_LIMITS.PROTAGONIST_PREMISE),
    activeCharacterId: sanitizeId(campaign.activeCharacterId, 'char'),
    sceneId: sanitizeId(campaign.sceneId, 'scene'),
    sceneTitle: truncateStr(campaign.sceneTitle, FIELD_LIMITS.SCENE_TITLE),
    sceneLocation: truncateStr(campaign.sceneLocation, FIELD_LIMITS.SCENE_LOCATION),
    sceneTimeOfDay: VALID_TIMES_OF_DAY.includes(campaign.sceneTimeOfDay)
      ? campaign.sceneTimeOfDay
      : 'dusk',
    sceneMood: truncateStr(campaign.sceneMood, FIELD_LIMITS.SCENE_MOOD),
    trust: clampGauge(campaign.trust),
    warmth: clampGauge(campaign.warmth),
    tension: clampGauge(campaign.tension),
    summary: truncateStr(campaign.summary, FIELD_LIMITS.SUMMARY),
    journal: sanitizeJournal(campaign.journal),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'archived') {
        return normalized;
      }
      await updateDoc(ref, {
        title: normalized.title,
        protagonistName: normalized.protagonistName,
        protagonistRole: normalized.protagonistRole,
        protagonistPremise: normalized.protagonistPremise,
        activeCharacterId: normalized.activeCharacterId,
        sceneId: normalized.sceneId,
        sceneTitle: normalized.sceneTitle,
        sceneLocation: normalized.sceneLocation,
        sceneTimeOfDay: normalized.sceneTimeOfDay,
        sceneMood: normalized.sceneMood,
        trust: normalized.trust,
        warmth: normalized.warmth,
        tension: normalized.tension,
        summary: normalized.summary,
        journal: normalized.journal,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: normalized.id,
        ownerId: userId,
        title: normalized.title,
        status: 'active',
        protagonistName: normalized.protagonistName,
        protagonistRole: normalized.protagonistRole,
        protagonistPremise: normalized.protagonistPremise,
        activeCharacterId: normalized.activeCharacterId,
        sceneId: normalized.sceneId,
        sceneTitle: normalized.sceneTitle,
        sceneLocation: normalized.sceneLocation,
        sceneTimeOfDay: normalized.sceneTimeOfDay,
        sceneMood: normalized.sceneMood,
        trust: normalized.trust,
        warmth: normalized.warmth,
        tension: normalized.tension,
        summary: normalized.summary,
        journal: normalized.journal,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listCampaignMessages(
  userId: string,
  campaignId: string
): Promise<DialogueMessage[]> {
  const cId = sanitizeId(campaignId, 'camp');
  const path = `users/${userId}/campaigns/${cId}/messages`;
  try {
    const q = query(
      collection(db, 'users', userId, 'campaigns', cId, 'messages'),
      where('ownerId', '==', userId),
      where('campaignId', '==', cId),
      orderBy('createdAt', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? userId),
        campaignId: cId,
        speaker: (data.speaker ?? 'character') as DialogueMessage['speaker'],
        speakerName: String(data.speakerName ?? 'Narrator'),
        characterId: String(data.characterId ?? 'system'),
        modality: (data.modality ?? 'text') as DialogueMessage['modality'],
        content: String(data.content ?? ''),
        createdAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function appendCampaignMessage(
  userId: string,
  campaignId: string,
  message: Omit<DialogueMessage, 'ownerId' | 'campaignId'>
): Promise<void> {
  const cId = sanitizeId(campaignId, 'camp');
  const mId = sanitizeId(message.id, 'msg');
  const path = `users/${userId}/campaigns/${cId}/messages/${mId}`;
  const content = truncateStr(message.content, FIELD_LIMITS.MESSAGE_CONTENT);
  if (!content) return;

  try {
    await setDoc(doc(db, 'users', userId, 'campaigns', cId, 'messages', mId), {
      id: mId,
      ownerId: userId,
      campaignId: cId,
      speaker: message.speaker,
      speakerName: truncateStr(message.speakerName, 80) || 'Speaker',
      characterId: sanitizeId(message.characterId || 'system', 'char'),
      modality: message.modality,
      content,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
