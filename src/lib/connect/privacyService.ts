/**
 * Privacy, Safety, Blocking & Moderation Service for STREAKLOOP
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  UserPrivacySettings,
  DEFAULT_PRIVACY_SETTINGS,
  UserBlock,
  UserReport,
  ReportCategory,
} from './connectTypes';
import { logFirestoreRead, logFirestoreWrite } from '../firestoreLogger';

// Memory cache for blocked user IDs
let blockedUsersCache: Set<string> | null = null;
let blockedUsersCacheUid: string | null = null;
let blockedUsersCacheTimestamp = 0;
const BLOCKED_CACHE_TTL = 3 * 60 * 1000; // 3 minutes

export async function getUserPrivacySettings(uid: string): Promise<UserPrivacySettings> {
  try {
    const docRef = doc(db, 'users', uid);
    logFirestoreRead('privacyService:getUserPrivacySettings', `users/${uid}`);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        ...DEFAULT_PRIVACY_SETTINGS,
        ...(data.privacy || {}),
      };
    }
  } catch (err) {
    console.warn('Failed to load privacy settings from cloud, using defaults:', err);
  }
  return DEFAULT_PRIVACY_SETTINGS;
}

export async function updateUserPrivacySettings(
  uid: string,
  settings: Partial<UserPrivacySettings>
): Promise<boolean> {
  try {
    const docRef = doc(db, 'users', uid);
    logFirestoreWrite('privacyService:updateUserPrivacySettings', `users/${uid}`, 'update');
    await setDoc(
      docRef,
      {
        privacy: settings,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('Failed to update privacy settings:', err);
    return false;
  }
}

/**
 * Get all user UIDs blocked by current user
 */
export async function getBlockedUserIds(uid: string): Promise<Set<string>> {
  const now = Date.now();
  if (
    blockedUsersCache &&
    blockedUsersCacheUid === uid &&
    now - blockedUsersCacheTimestamp < BLOCKED_CACHE_TTL
  ) {
    return blockedUsersCache;
  }

  try {
    const q = query(collection(db, 'blocks'), where('blockerUid', '==', uid));
    logFirestoreRead('privacyService:getBlockedUserIds', `blocks?blockerUid=${uid}`);
    const snap = await getDocs(q);
    const blockedSet = new Set<string>();
    snap.forEach((d) => {
      const data = d.data() as UserBlock;
      if (data.blockedUid) {
        blockedSet.add(data.blockedUid);
      }
    });

    blockedUsersCache = blockedSet;
    blockedUsersCacheUid = uid;
    blockedUsersCacheTimestamp = now;
    return blockedSet;
  } catch (err) {
    console.warn('Failed to load blocked users from cloud:', err);
    return blockedUsersCache || new Set();
  }
}

/**
 * Block a user
 */
export async function blockUser(
  blockerUid: string,
  blockedUid: string,
  blockedUsername: string
): Promise<boolean> {
  if (!blockerUid || !blockedUid || blockerUid === blockedUid) {
    return false;
  }

  const blockId = `${blockerUid}_${blockedUid}`;
  try {
    const docRef = doc(db, 'blocks', blockId);
    logFirestoreWrite('privacyService:blockUser', `blocks/${blockId}`, 'set');
    await setDoc(docRef, {
      id: blockId,
      blockerUid,
      blockedUid,
      blockedUsername,
      createdAt: serverTimestamp(),
    });

    if (blockedUsersCache && blockedUsersCacheUid === blockerUid) {
      blockedUsersCache.add(blockedUid);
    }
    return true;
  } catch (err) {
    console.error('Failed to block user:', err);
    return false;
  }
}

/**
 * Unblock a user
 */
export async function unblockUser(blockerUid: string, blockedUid: string): Promise<boolean> {
  const blockId = `${blockerUid}_${blockedUid}`;
  try {
    const docRef = doc(db, 'blocks', blockId);
    logFirestoreWrite('privacyService:unblockUser', `blocks/${blockId}`, 'delete');
    await deleteDoc(docRef);

    if (blockedUsersCache && blockedUsersCacheUid === blockerUid) {
      blockedUsersCache.delete(blockedUid);
    }
    return true;
  } catch (err) {
    console.error('Failed to unblock user:', err);
    return false;
  }
}

/**
 * Check if interaction is blocked between two users
 */
export async function isBlockedBetween(uid1: string, uid2: string): Promise<boolean> {
  if (!uid1 || !uid2) return false;
  const blocked1 = await getBlockedUserIds(uid1);
  if (blocked1.has(uid2)) return true;
  const blocked2 = await getBlockedUserIds(uid2);
  return blocked2.has(uid1);
}

/**
 * Submit moderation report
 */
export async function submitReport(report: {
  reporterUid: string;
  reportedUid: string;
  reportedUsername: string;
  targetType: 'user' | 'message' | 'group' | 'call';
  targetId?: string;
  category: ReportCategory;
  description: string;
}): Promise<boolean> {
  try {
    const reportId = `rep_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const docRef = doc(db, 'reports', reportId);
    logFirestoreWrite('privacyService:submitReport', `reports/${reportId}`, 'set');
    await setDoc(docRef, {
      ...report,
      id: reportId,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.error('Failed to submit report:', err);
    return false;
  }
}
