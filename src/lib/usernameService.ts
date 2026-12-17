/**
 * Centralized Username Identity System for STREAKLOOP
 *
 * SPECIFICATION REQUIREMENTS:
 * 1. Every registered user can have one unique username.
 * 2. Globally unique & CASE-INSENSITIVE (e.g. vimlesh == Vimlesh == VIMLESH).
 * 3. Normalization: trim(username).toLowerCase().
 * 4. Rules: 3-20 characters, letters, numbers, underscore, no spaces, no unsafe characters.
 * 5. Prevent reserved usernames (admin, administrator, support, streakloop, official, system, root, api, help, moderator).
 * 6. ATOMIC creation/updating using Firestore documents (usernames/{normalizedUsername}).
 * 7. Permanently associated with user's account.
 * 8. Never expose internal database IDs in public links/cards.
 */

import { doc, getDoc, getDocFromServer, runTransaction, serverTimestamp, collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from './firebase';
import { isCloudSyncableUser } from './authUtils';
import { logFirestoreRead, logFirestoreWrite } from './firestoreLogger';

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'support',
  'streakloop',
  'official',
  'system',
  'root',
  'api',
  'help',
  'moderator',
  'guest',
  'null',
  'undefined',
  'settings',
  'more',
  'home',
  'login',
  'signup',
  'profile',
  'social',
  'challenge',
  'invite',
]);

export interface UsernameValidationResult {
  isValid: boolean;
  normalized: string;
  error?: string;
}

export interface ClaimUsernameResult {
  success: boolean;
  username: string;
  normalized: string;
  error?: string;
}

export interface PublicUserProfile {
  uid: string;
  username: string;
  normalizedUsername: string;
  displayName?: string;
  avatarUrl?: string;
  streak?: number;
  lifetimeXP?: number;
  level?: number;
  momentum?: number;
  updatedAt?: string;
}

/**
 * Normalizes username: trim & lowercase.
 */
export function normalizeUsername(input: string): string {
  if (!input) return '';
  return input.trim().toLowerCase();
}

/**
 * Validates syntax, length, character set, and reserved status.
 */
export function validateUsernameSyntax(input: string): UsernameValidationResult {
  const normalized = normalizeUsername(input);

  if (!normalized || normalized.length < 3) {
    return { isValid: false, normalized, error: 'Username must be at least 3 characters long.' };
  }

  if (normalized.length > 20) {
    return { isValid: false, normalized, error: 'Username cannot exceed 20 characters.' };
  }

  const allowedRegex = /^[a-z0-9_]+$/;
  if (!allowedRegex.test(normalized)) {
    return { isValid: false, normalized, error: 'Username can only contain letters, numbers, and underscores.' };
  }

  if (RESERVED_USERNAMES.has(normalized)) {
    return { isValid: false, normalized, error: 'This username is reserved and cannot be claimed.' };
  }

  return { isValid: true, normalized };
}

/**
 * Check whether a username is available in Firestore
 */
export async function checkUsernameAvailability(username: string, currentUid?: string): Promise<{ available: boolean; error?: string }> {
  const validation = validateUsernameSyntax(username);
  if (!validation.isValid) {
    return { available: false, error: validation.error };
  }

  try {
    const docRef = doc(db, 'usernames', validation.normalized);
    logFirestoreRead('usernameService:checkAvailability', `usernames/${validation.normalized}`);
    const snap = await getDocFromServer(docRef);
    return !snap.exists() || (currentUid && snap.data().uid === currentUid)
      ? { available: true }
      : { available: false, error: 'That username is already taken.' };
  } catch (err: any) {
    console.warn('Error checking username availability:', err);
    return { available: false, error: 'Cannot verify this username. Check your connection and retry.' };
  }
}

/**
 * ATOMIC Claim or Update Username in Firestore.
 * Handles race conditions safely.
 */
export async function claimUsername(
  userId: string,
  rawUsername: string,
  oldRawUsername?: string,
  setup?: {name: string; avatarUrl: string; email: string}
): Promise<ClaimUsernameResult> {
  const validation = validateUsernameSyntax(rawUsername);
  if (!validation.isValid) {
    return { success: false, username: rawUsername, normalized: validation.normalized, error: validation.error };
  }

  const cleanOriginal = rawUsername.trim();
  const normalized = validation.normalized;
  if (!isCloudSyncableUser(userId)) {
    return { success: false, username: cleanOriginal, normalized, error: 'Sign in to claim a username.' };
  }

  try {
    const newUsernameRef = doc(db, 'usernames', normalized);
    const userDocRef = doc(db, 'users', userId);

    logFirestoreWrite('usernameService:claimUsername', `usernames/${normalized}`, 'set');
    await runTransaction(db, async (transaction) => {
      const profile = (await transaction.get(userDocRef)).data();
      const previous = profile?.userNameNormalized || profile?.userName || oldRawUsername || '';
      const oldNormalized = typeof previous === 'string' ? normalizeUsername(previous) : '';
      const usernameDoc = await transaction.get(newUsernameRef);

      if (usernameDoc.exists()) {
        const existingData = usernameDoc.data();
        if (existingData.uid !== userId) {
          throw new Error('That username was just taken.');
        }
      }

      // If user previously owned another username, release it
      if (/^[a-z0-9_]{3,20}$/.test(oldNormalized) && oldNormalized !== normalized) {
        const oldRef = doc(db, 'usernames', oldNormalized);
        const old = await transaction.get(oldRef);
        if (old.data()?.uid === userId) transaction.delete(oldRef);
      }

      // Claim new username
      transaction.set(newUsernameRef, {
        uid: userId,
        username: cleanOriginal,
        normalized,
        updatedAt: serverTimestamp(),
        createdAt: usernameDoc.exists() ? usernameDoc.data().createdAt || serverTimestamp() : serverTimestamp(),
      });

      // Update user document
      transaction.set(
        userDocRef,
        {
          name: setup?.name || profile?.name || 'Explorer',
          ...(setup ? {
            displayName: setup.name,
            avatarUrl: setup.avatarUrl,
            ...(setup.email.length <= 100 ? {email: setup.email} : {}),
            onboardingCompleted: true,
            hasCompletedOnboarding: true,
          } : {}),
          userName: cleanOriginal,
          userNameNormalized: normalized,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    });


    return {
      success: true,
      username: cleanOriginal,
      normalized,
    };
  } catch (err: any) {
    console.error('Failed to claim username:', err);
    return {
      success: false,
      username: cleanOriginal,
      normalized,
      error: err.message || 'Failed to claim username. Please retry.',
    };
  }
}

// Public discovery never needs access to private account documents.
function publicHandle(data: Record<string, string>): PublicUserProfile {
  return { uid: data.uid, username: data.username, normalizedUsername: data.normalized, displayName: data.username };
}

export async function searchUsersByUsername(queryStr: string, currentUid?: string): Promise<PublicUserProfile[]> {
  const normQuery = normalizeUsername(queryStr);
  if (!normQuery || normQuery.length < 2) return [];

  const usernamesColl = collection(db, 'usernames');
  // Prefix search in Firestore using range query
  const q = query(
    usernamesColl,
    where('normalized', '>=', normQuery),
    where('normalized', '<=', normQuery + '\uf8ff'),
    limit(6)
  );

  logFirestoreRead('usernameService:searchUsers', `usernames (prefix: ${normQuery})`);
  const snapshot = await getDocs(q);
  const results: PublicUserProfile[] = [];

  for (const d of snapshot.docs) {
    const data = d.data();
    if (data.uid !== currentUid) results.push(publicHandle(data));
  }
  return results;
}

/**
 * Get public profile by username
 */
export async function getPublicProfileByUsername(username: string): Promise<PublicUserProfile | null> {
  const normalized = normalizeUsername(username);
  if (!normalized) return null;

  if (!validateUsernameSyntax(normalized).isValid) return null;
  try {
    const uRef = doc(db, 'usernames', normalized);
    logFirestoreRead('usernameService:getPublicProfile', `usernames/${normalized}`);
    const uSnap = await getDoc(uRef);
    if (!uSnap.exists()) return null;

    return publicHandle(uSnap.data());
  } catch (err) {
    console.warn('Error fetching public profile by username:', err);
    return null;
  }
}

export async function searchPeople(queryStr: string, currentUid?: string): Promise<PublicUserProfile[]> {
  const handle = normalizeUsername(queryStr).replace(/^@/, '');
  if (!/^[a-z0-9_]{2,20}$/.test(handle)) return [];
  return searchUsersByUsername(handle, currentUid);
}
