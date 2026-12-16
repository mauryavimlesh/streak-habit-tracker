import { auth } from './firebase';

// Cached records owned by a different account are never guest imports.
export function isGuestRecord(owner?: string | null): boolean {
  return !owner || owner === 'local' || owner === 'default' || owner === 'guest' || /^guest_\d/.test(owner);
}

/**
 * Validates whether the given userId belongs to an actively authenticated Firebase user.
 * Prevents unauthorized Firestore writes/reads for guest, local, default, or unauthenticated states.
 */
export function isCloudSyncableUser(userId?: string | null): boolean {
  if (!userId) return false;
  if (
    userId === 'local' ||
    userId === 'default' ||
    userId === 'guest' ||
    userId.startsWith('guest_')
  ) {
    return false;
  }
  // Check that Firebase auth has an active authenticated user matching this userId
  if (!auth?.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== userId) {
    return false;
  }
  return true;
}
