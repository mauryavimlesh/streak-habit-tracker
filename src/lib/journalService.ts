import {readOnce} from './readBudget';
import { db } from './firebase';
import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import { trackJournalEntryCreated, trackJournalEntryEdited, trackJournalEntryDeleted } from './analyticsService';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import { isCloudSyncableUser, isGuestRecord } from './authUtils';
import { logFirestoreRead, logFirestoreWrite } from './firestoreLogger';

export type JournalMood = 'great' | 'good' | 'neutral' | 'tired' | 'stressed';

export interface JournalEntry {
  id: string;
  journalId?: string;
  userId?: string;
  date: string; // YYYY-MM-DD
  time: string; // e.g. "9:30 PM"
  mood: JournalMood;
  title?: string;
  text: string;
  content?: string;
  productivityRating?: number; // 1-5
  momentum?: number; // 0-100
  tags?: string[];
  images?: string[];
  linkedHabitIds?: string[];
  linkedGoalIds?: string[];
  prompt?: string;
  createdAt?: string;
  updatedAt?: string;
}

const LOCAL_JOURNAL_KEY = 'streak_journal_v1';

const DEFAULT_ENTRIES: JournalEntry[] = [
  {
    id: 'entry-seed-1',
    date: new Date().toISOString().split('T')[0],
    time: '8:45 PM',
    mood: 'great',
    title: 'Focused deep-work sprint & morning 5k',
    text: 'Hit flow state early in the morning after the outdoor run. Consistency is becoming natural rather than forced. Tomorrow I will tackle the highest-friction task first.',
    tags: ['Fitness', 'Deep Work', 'Consistency'],
    prompt: 'What went well today?',
  },
  {
    id: 'entry-seed-2',
    date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
    time: '9:15 PM',
    mood: 'good',
    title: 'Clean recovery & hydration check',
    text: 'Drank all 8 glasses of water. Felt more sustained energy throughout the late afternoon without reaching for extra caffeine. Sleep discipline is improving.',
    tags: ['Health', 'Hydration', 'Energy'],
    prompt: 'What gave me energy today?',
  },
];

const JOURNAL_INITIALIZED_KEY = 'streak_journal_initialized';

export function deduplicateJournal(entries: JournalEntry[]): JournalEntry[] {
  const seenIds = new Set<string>();
  const seenContent = new Set<string>();
  const result: JournalEntry[] = [];

  for (const entry of entries) {
    if (!entry || !entry.text) continue;
    if (entry.id && seenIds.has(entry.id)) continue;
    const normalizedTags = Array.isArray(entry.tags)
      ? [...entry.tags].map((t) => String(t).trim().toLowerCase()).sort()
      : [];
    const normalizedImages = Array.isArray(entry.images) ? entry.images : [];
    const contentKey = JSON.stringify([
      (entry.date || '').trim(),
      (entry.time || '').trim(),
      (entry.mood || '').trim(),
      (entry.title || '').trim(),
      (entry.text || '').trim(),
      normalizedTags,
      normalizedImages,
    ]);
    if (seenContent.has(contentKey)) continue;

    if (entry.id) seenIds.add(entry.id);
    seenContent.add(contentKey);
    result.push(entry);
  }

  return result.sort((a, b) => b.date.localeCompare(a.date));
}

export function readLocalJournal(): JournalEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_JOURNAL_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return deduplicateJournal(parsed);
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveLocalJournal(entries: JournalEntry[]): void {
  try {
    const clean = deduplicateJournal(entries);
    localStorage.setItem(LOCAL_JOURNAL_KEY, JSON.stringify(clean));
  } catch {
    // Ignore
  }
}

let journalOwner='';
let journalMemoryCache: JournalEntry[] | null = null;
let journalCacheTimestamp = 0;
const CACHE_TTL = 5 * 60 * 1000;

export function clearJournalCache() {
  journalMemoryCache = null;
}

export async function getUserJournal(userId?: string, force = false): Promise<JournalEntry[]> {
  const local = readLocalJournal();
  if (!isCloudSyncableUser(userId)) {
    return deduplicateJournal(local.filter(row=>isGuestRecord(userId)?isGuestRecord(row.userId):row.userId===userId));
  }

  if (!force && journalOwner===userId && journalMemoryCache && journalMemoryCache.every(e=>e.userId===userId) && Date.now() - journalCacheTimestamp < CACHE_TTL) {
    return journalMemoryCache;
  }

  try {
    const q = query(collection(db, 'journal_logs'), where('userId', '==', userId), limit(100));
    logFirestoreRead('journalService:getUserJournal', `journal_logs (userId: ${userId})`);
    const snapshot = await readOnce(userId,'Journal',force?'refresh':'all',()=>getDocs(q));
    if(!isCloudSyncableUser(userId))return [];
    journalOwner=userId;
    const rawFirestoreEntries: JournalEntry[] = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        userId: data.userId,
        date: data.date,
        time: data.time || '8:00 PM',
        mood: (data.mood as JournalMood) || 'good',
        title: data.title,
        text: data.text || '',
        tags: data.tags || [],
        images: data.images || [],
        linkedHabitIds: data.linkedHabitIds || [],
        linkedGoalIds: data.linkedGoalIds || [],
        prompt: data.prompt,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : undefined,
      };
    });

    const firestoreEntries=rawFirestoreEntries;
    if (firestoreEntries.length > 0) {
      const clean = deduplicateJournal(firestoreEntries);
      saveLocalJournal(clean);
      localStorage.setItem(JOURNAL_INITIALIZED_KEY, 'true');
      journalMemoryCache = clean;
      journalCacheTimestamp = Date.now();
      return clean;
    } else {
      const isInit = localStorage.getItem(JOURNAL_INITIALIZED_KEY);
      if (isInit) {
        saveLocalJournal([]);
        journalMemoryCache = [];
        journalCacheTimestamp = Date.now();
        return [];
      }
      return deduplicateJournal(local.filter(row=>isGuestRecord(userId)?isGuestRecord(row.userId):row.userId===userId));
    }
  } catch (err) {
    console.warn('Firestore journal query fallback to local:', err);
    return deduplicateJournal(local.filter(row=>isGuestRecord(userId)?isGuestRecord(row.userId):row.userId===userId));
  }
}

export async function createJournalEntry(
  entryData: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>,
  userId?: string
): Promise<JournalEntry> {
  const tempId = 'temp_journal_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const newEntry: JournalEntry = {
    ...entryData,
    id: tempId,
    journalId: tempId,
    userId,
    content: entryData.text || entryData.content || '',
    productivityRating: entryData.productivityRating,
    momentum: entryData.momentum,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const local = readLocalJournal();
  local.unshift(newEntry);
  saveLocalJournal(local);

  if (isCloudSyncableUser(userId)) {
    try {
      const docRef = await addDoc(collection(db, 'journal_logs'), {
        userId,
        date: newEntry.date,
        time: newEntry.time,
        mood: newEntry.mood,
        title: newEntry.title || '',
        text: newEntry.text,
        content: newEntry.text,
        productivityRating: newEntry.productivityRating ?? null,
        momentum: newEntry.momentum ?? null,
        tags: newEntry.tags || [],
        images: newEntry.images || [],
        linkedHabitIds: newEntry.linkedHabitIds || [],
        linkedGoalIds: newEntry.linkedGoalIds || [],
        prompt: newEntry.prompt || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      newEntry.id = docRef.id;
      newEntry.journalId = docRef.id;
      const updatedLocal = readLocalJournal().map((e) => (e.id === tempId ? newEntry : e));
      saveLocalJournal(updatedLocal);
    } catch (err) {
      console.warn('Could not sync journal entry to Firestore:', err);
      handleFirestoreError(err, OperationType.CREATE, 'journal_logs');
    }
  }

  // Create Calendar activity for the journal entry
  try {
    const { saveActivity } = await import('./activityService');
    await saveActivity(
      {
        userId: userId || 'local',
        name: newEntry.title || 'Daily Journal Reflection',
        category: 'Journal',
        subject: 'Reflection',
        date: newEntry.date,
        time: newEntry.time || '20:00',
        durationMinutes: 5,
        durationSeconds: 300,
        completionStatus: 'completed',
        notes: (newEntry.text || '').substring(0, 100),
      },
      userId || 'local'
    );
  } catch (actErr) {
    console.warn('Could not create calendar activity for journal:', actErr);
  }

  trackJournalEntryCreated(newEntry.mood);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('streak_journal_updated', { detail: newEntry }));
  }
  return newEntry;
}

export async function updateJournalEntry(
  entryId: string,
  updates: Partial<JournalEntry>,
  userId?: string
): Promise<JournalEntry | null> {
  const local = readLocalJournal();
  const index = local.findIndex((e) => e.id === entryId);
  if (index === -1) return null;

  const updated: JournalEntry = {
    ...local[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  local[index] = updated;
  saveLocalJournal(local);

  if (isCloudSyncableUser(userId) && !entryId.startsWith('temp_journal_')) {
    try {
      await updateDoc(doc(db, 'journal_logs', entryId), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Could not sync journal update to Firestore:', err);
      handleFirestoreError(err, OperationType.UPDATE, `journal_logs/${entryId}`);
    }
  }

  trackJournalEntryEdited(updated.mood);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('streak_journal_updated', { detail: updated }));
  }
  return updated;
}

export async function deleteJournalEntry(entryId: string, userId?: string): Promise<boolean> {
  const local = readLocalJournal();
  const filtered = local.filter((e) => e.id !== entryId);
  saveLocalJournal(filtered);

  if (isCloudSyncableUser(userId)) {
    try {
      await deleteDoc(doc(db, 'journal_logs', entryId));
    } catch (err) {
      console.warn('Could not delete journal in Firestore:', err);
      handleFirestoreError(err, OperationType.DELETE, `journal_logs/${entryId}`);
    }
  }

  trackJournalEntryDeleted();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('streak_journal_updated', { detail: { id: entryId } }));
  }
  return true;
}


export const syncLocalJournalToCloud = async (userId: string) => {
  if (!isCloudSyncableUser(userId)) return;
  const localJournal = readLocalJournal();
  let syncCount = 0;
  for (const entry of localJournal) {
    if (isGuestRecord(entry.userId)) {
      entry.userId = userId;
      const targetDocId = entry.id || 'journal_' + Date.now();
      const targetDocRef = doc(db, 'journal_logs', targetDocId);
      try {
        const journalPayload: Record<string, any> = {
          userId,
          date: entry.date,
          text: entry.text || '',
          updatedAt: serverTimestamp(),
        };
        if (entry.time) journalPayload.time = entry.time;
        if (entry.mood) journalPayload.mood = entry.mood;
        if (entry.title) journalPayload.title = entry.title;
        if (entry.prompt) journalPayload.prompt = entry.prompt;
        if (Array.isArray(entry.tags)) journalPayload.tags = entry.tags;
        if (Array.isArray(entry.images)) journalPayload.images = entry.images;
        if (Array.isArray(entry.linkedHabitIds)) journalPayload.linkedHabitIds = entry.linkedHabitIds;
        if (Array.isArray(entry.linkedGoalIds)) journalPayload.linkedGoalIds = entry.linkedGoalIds;

        logFirestoreWrite('journalService:syncLocalJournalToCloud', `journal_logs/${targetDocId}`, 'set');
        await setDoc(targetDocRef, journalPayload, { merge: true });
        syncCount++;
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `journal_logs/${targetDocId}`);
      }
    }
  }
  if (syncCount > 0) {
    saveLocalJournal(localJournal);
  }
};

export function subscribeToJournal(
  userId: string | undefined,
  callback: (entries: JournalEntry[]) => void
): () => void {
  if (!isCloudSyncableUser(userId)) {
    callback(readLocalJournal());
    return () => {};
  }

  const q = query(collection(db, 'journal_logs'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const firestoreEntries: JournalEntry[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          userId: data.userId,
          date: data.date,
          time: data.time || '8:00 PM',
          mood: (data.mood as JournalMood) || 'good',
          title: data.title,
          text: data.text || '',
          tags: data.tags || [],
          images: data.images || [],
          linkedHabitIds: data.linkedHabitIds || [],
          linkedGoalIds: data.linkedGoalIds || [],
          prompt: data.prompt,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : undefined,
        };
      });

      if (firestoreEntries.length > 0) {
        const sorted = firestoreEntries.sort((a, b) => b.date.localeCompare(a.date));
        saveLocalJournal(sorted);
        callback(sorted);
      } else {
        callback(readLocalJournal());
      }
    },
    (err) => {
      console.warn('subscribeToJournal error fallback to local:', err);
      callback(readLocalJournal());
    }
  );
}
