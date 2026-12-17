/**
 * Low-Write User Presence & Activity Service for STREAKLOOP
 *
 * Implements strict write-throttling (5-minute cooldown) to protect database
 * quotas while providing accurate online/last-active indicators.
 */

import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { logFirestoreWrite } from '../firestoreLogger';

let lastPresenceWrite = 0;
const PRESENCE_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes minimum between writes

export function touchUserPresence(uid: string): void {
  if (!uid) return;
  const now = Date.now();
  if (now - lastPresenceWrite < PRESENCE_COOLDOWN_MS) {
    return;
  }

  lastPresenceWrite = now;
  try {
    const userRef = doc(db, 'users', uid);
    logFirestoreWrite('presenceService:touchUserPresence', `users/${uid}`, 'update');
    updateDoc(userRef, {
      lastActive: serverTimestamp(),
      isOnline: true,
    }).catch(() => {
      // Non-blocking
    });
  } catch {
    // Non-blocking
  }
}

/**
 * Format relative presence label (e.g. 'Online', 'Active 10m ago', 'Active yesterday')
 */
export function formatPresence(lastActive?: any, isOnline?: boolean): string {
  if (isOnline) return 'Online';
  if (!lastActive) return 'Offline';

  let timestamp = 0;
  if (typeof lastActive === 'string') {
    timestamp = new Date(lastActive).getTime();
  } else if (lastActive?.toMillis) {
    timestamp = lastActive.toMillis();
  } else if (lastActive?.seconds) {
    timestamp = lastActive.seconds * 1000;
  }

  if (!timestamp || isNaN(timestamp)) return 'Offline';

  const diffMs = Date.now() - timestamp;
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 5) return 'Online';
  if (diffMins < 60) return `Active ${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Active ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `Active ${diffDays}d ago`;
}
