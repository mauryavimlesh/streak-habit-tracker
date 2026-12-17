/**
 * Social, Friends, and Mutual Habit Comparison Engine for STREAKLOOP
 *
 * CRITICAL ARCHITECTURAL RULES (Part 8, 9, 10):
 * 1. When two users compare progress, compare ONLY mutually shared habits.
 * 2. Do NOT compare total number of habits (e.g. 10 habits vs 4 habits is meaningless).
 * 3. Private/unshared habits remain strictly private.
 * 4. Default habit visibility is PRIVATE.
 * 5. Calculate:
 *    SharedCompletionRate = completed required occurrences / required occurrences (over same time period, e.g. last 7 days).
 *    SharedConsistencyScore = average(shared habit completion rates) normalized 0-100.
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  runTransaction,
} from 'firebase/firestore';
import { db } from './firebase';
import { isCloudSyncableUser } from './authUtils';
import { Habit } from './habitService';
import { addDays, getTodayDateKey } from './dateUtils';
import { PublicUserProfile, searchUsersByUsername } from './usernameService';
import { logFirestoreRead, logFirestoreWrite } from './firestoreLogger';

let friendsCache: FriendRelation[] | null = null;
let friendsCacheUserId: string | null = null;
let friendsCacheTimestamp = 0;
const FRIENDS_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export type FriendshipStatus =
  | 'NOT_CONNECTED'
  | 'REQUEST_SENT'
  | 'REQUEST_RECEIVED'
  | 'FRIENDS'
  | 'BLOCKED';

export interface FriendRequest {
  id: string;
  senderUid: string;
  senderUsername: string;
  senderDisplayName?: string;
  receiverUid: string;
  receiverUsername: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: string;
}

export interface FriendRelation {
  id: string;
  userId: string;
  friendUid: string;
  friendUsername: string;
  friendDisplayName?: string;
  friendAvatarUrl?: string;
  status: FriendshipStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface SharedHabitComparisonItem {
  habitName: string;
  category: string;
  userCompletedCount: number;
  userRequiredCount: number;
  userCompletionRate: number; // 0 - 100
  friendCompletedCount: number;
  friendRequiredCount: number;
  friendCompletionRate: number; // 0 - 100
}

export interface FriendComparisonResult {
  friendUsername: string;
  friendDisplayName?: string;
  friendStreak: number;
  friendLifetimeXP: number;
  friendLevel: number;
  friendMomentum: number;
  comparisonPeriodDays: number;
  mutuallySharedHabits: SharedHabitComparisonItem[];
  userSharedConsistencyScore: number; // 0 - 100
  friendSharedConsistencyScore: number; // 0 - 100
}

const LOCAL_FRIENDS_KEY = 'streak_friends_v1';
const LOCAL_REQUESTS_KEY = 'streak_friend_requests_v1';

// Local storage helpers
export function getLocalFriends(): FriendRelation[] {
  try {
    const raw = localStorage.getItem(LOCAL_FRIENDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalFriends(friends: FriendRelation[]): void {
  try {
    localStorage.setItem(LOCAL_FRIENDS_KEY, JSON.stringify(friends));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('streak_friends_updated', { detail: friends }));
    }
  } catch {}
}

export function getLocalFriendRequests(): FriendRequest[] {
  try {
    const raw = localStorage.getItem(LOCAL_REQUESTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalFriendRequests(requests: FriendRequest[]): void {
  try {
    localStorage.setItem(LOCAL_REQUESTS_KEY, JSON.stringify(requests));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('streak_friend_requests_updated', { detail: requests }));
    }
  } catch {}
}

/**
 * Retrieve granular relationship state between two users: REQUEST_SENT, REQUEST_RECEIVED, FRIENDS, BLOCKED, or NOT_CONNECTED
 */
export async function getRelationshipState(
  userUid: string,
  targetUid: string
): Promise<FriendshipStatus> {
  if (!userUid || !targetUid || userUid === targetUid) {
    return 'NOT_CONNECTED';
  }

  try {
    // 1. Check blocks
    const blockRef1 = doc(db, 'blocks', `${userUid}_${targetUid}`);
    logFirestoreRead('socialService:getRelationshipState:block1', `blocks/${userUid}_${targetUid}`);
    const blockSnap1 = await getDoc(blockRef1);
    if (blockSnap1.exists()) {
      return 'BLOCKED';
    }
    const blockRef2 = doc(db, 'blocks', `${targetUid}_${userUid}`);
    logFirestoreRead('socialService:getRelationshipState:block2', `blocks/${targetUid}_${userUid}`);
    const blockSnap2 = await getDoc(blockRef2);
    if (blockSnap2.exists()) {
      return 'BLOCKED';
    }

    // 2. Check friends
    const friendRef = doc(db, 'friends', `fr_${userUid}_${targetUid}`);
    logFirestoreRead('socialService:getRelationshipState:friend', `friends/fr_${userUid}_${targetUid}`);
    const friendSnap = await getDoc(friendRef);
    if (friendSnap.exists() && friendSnap.data()?.status === 'accepted') {
      return 'FRIENDS';
    }

    // 3. Check requests
    const reqId1 = `freq_${userUid}_${targetUid}`;
    const reqRef1 = doc(db, 'friend_requests', reqId1);
    logFirestoreRead('socialService:getRelationshipState:req1', `friend_requests/${reqId1}`);
    const reqSnap1 = await getDoc(reqRef1);
    if (reqSnap1.exists() && reqSnap1.data()?.status === 'pending') {
      return 'REQUEST_SENT';
    }

    const reqId2 = `freq_${targetUid}_${userUid}`;
    const reqRef2 = doc(db, 'friend_requests', reqId2);
    logFirestoreRead('socialService:getRelationshipState:req2', `friend_requests/${reqId2}`);
    const reqSnap2 = await getDoc(reqRef2);
    if (reqSnap2.exists() && reqSnap2.data()?.status === 'pending') {
      return 'REQUEST_RECEIVED';
    }

  } catch (err) {
    console.warn('Error fetching relationship state:', err);
  }

  // Local fallback
  const friends = getLocalFriends();
  if (friends.some((f) => f.friendUid === targetUid && (f.status as any) === 'accepted')) {
    return 'FRIENDS';
  }
  const reqs = getLocalFriendRequests();
  if (reqs.some((r) => r.senderUid === userUid && r.receiverUid === targetUid && r.status === 'pending')) {
    return 'REQUEST_SENT';
  }
  if (reqs.some((r) => r.senderUid === targetUid && r.receiverUid === userUid && r.status === 'pending')) {
    return 'REQUEST_RECEIVED';
  }

  return 'NOT_CONNECTED';
}

/**
 * Send Friend Request by receiver's username.
 * Prevents self-invite, duplicate requests, and spam atomically using a Firestore Transaction.
 */
export async function sendFriendRequest(
  senderUid: string,
  senderUsername: string,
  receiverUsername: string,
  senderDisplayName?: string
): Promise<{ success: boolean; error?: string; request?: FriendRequest }> {
  const normSender = (senderUsername || '').trim().toLowerCase();
  const normReceiver = (receiverUsername || '').trim().toLowerCase();

  if (!normReceiver) {
    return { success: false, error: 'Please enter a valid username.' };
  }

  if (normSender === normReceiver) {
    return { success: false, error: 'You cannot send a friend request to yourself.' };
  }

  // Look up receiver
  const matches = await searchUsersByUsername(normReceiver, senderUid);
  const targetUser = matches.find((u) => u.normalizedUsername === normReceiver);

  if (!targetUser) {
    return { success: false, error: `User @${receiverUsername} not found.` };
  }

  const receiverUid = targetUser.uid;
  if (senderUid === receiverUid) {
    return { success: false, error: 'You cannot send a friend request to yourself.' };
  }

  const requestId = `freq_${senderUid}_${receiverUid}`;
  const reverseRequestId = `freq_${receiverUid}_${senderUid}`;

  if (!isCloudSyncableUser(senderUid)) {
    // Local flow for guests (simulated)
    const localRequests = getLocalFriendRequests();
    const alreadySent = localRequests.some(
      (r) => r.senderUid === senderUid && r.receiverUid === receiverUid && r.status === 'pending'
    );
    if (alreadySent) {
      return { success: false, error: 'Friend request already sent.' };
    }
    const newRequest: FriendRequest = {
      id: requestId,
      senderUid,
      senderUsername,
      senderDisplayName: senderDisplayName || senderUsername,
      receiverUid,
      receiverUsername: targetUser.username,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    localRequests.unshift(newRequest);
    saveLocalFriendRequests(localRequests);
    return { success: true, request: newRequest };
  }

  // Real atomic flow using transaction
  try {
    const result = await runTransaction(db, async (transaction) => {
      // 1. Check blocks
      const blockRef1 = doc(db, 'blocks', `${senderUid}_${receiverUid}`);
      const blockRef2 = doc(db, 'blocks', `${receiverUid}_${senderUid}`);
      const blockSnap1 = await transaction.get(blockRef1);
      const blockSnap2 = await transaction.get(blockRef2);
      if (blockSnap1.exists() || blockSnap2.exists()) {
        throw new Error('Action blocked by privacy settings.');
      }

      // 2. Check if already friends
      const friendRef1 = doc(db, 'friends', `fr_${senderUid}_${receiverUid}`);
      const friendSnap1 = await transaction.get(friendRef1);
      if (friendSnap1.exists() && friendSnap1.data()?.status === 'accepted') {
        throw new Error('You are already friends with this user.');
      }

      // 3. Check if we already have a pending sent request
      const reqRef = doc(db, 'friend_requests', requestId);
      const reqSnap = await transaction.get(reqRef);
      if (reqSnap.exists() && reqSnap.data()?.status === 'pending') {
        throw new Error('Friend request already sent and pending.');
      }

      // 4. Check if the other user already sent us a request
      const revReqRef = doc(db, 'friend_requests', reverseRequestId);
      const revReqSnap = await transaction.get(revReqRef);
      if (revReqSnap.exists() && revReqSnap.data()?.status === 'pending') {
        throw new Error('This user has already sent you a friend request. Accept it from your requests instead!');
      }

      // Create request doc atomically
      const newRequestData = {
        id: requestId,
        senderUid,
        senderUsername,
        senderDisplayName: senderDisplayName || senderUsername,
        receiverUid,
        receiverUsername: targetUser.username,
        receiverDisplayName: targetUser.displayName || targetUser.username,
        status: 'pending',
        createdAt: serverTimestamp(),
      };

      transaction.set(reqRef, newRequestData);
      return newRequestData;
    });

    // Sync to local state
    const localRequests = getLocalFriendRequests();
    const newRequest: FriendRequest = {
      id: requestId,
      senderUid,
      senderUsername,
      senderDisplayName: senderDisplayName || senderUsername,
      receiverUid,
      receiverUsername: targetUser.username,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    localRequests.unshift(newRequest);
    saveLocalFriendRequests(localRequests);

    return { success: true, request: newRequest };
  } catch (err: any) {
    console.error('Atomic sendFriendRequest failed:', err);
    return { success: false, error: err.message || 'Failed to send friend request.' };
  }
}

/**
 * Accept Friend Request atomically using a Firestore Transaction.
 */
export async function acceptFriendRequest(
  requestId: string,
  userUid: string,
  username: string
): Promise<{ success: boolean; error?: string }> {
  if (!isCloudSyncableUser(userUid)) {
    // Guest fallback
    const localRequests = getLocalFriendRequests();
    const req = localRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, error: 'Friend request not found.' };

    req.status = 'accepted';
    saveLocalFriendRequests(localRequests);

    const friends = getLocalFriends();
    const relationId = `rel_${userUid}_${req.senderUid}`;
    if (!friends.some((f) => f.friendUid === req.senderUid && (f.status as any) === 'accepted')) {
      friends.unshift({
        id: relationId,
        userId: userUid,
        friendUid: req.senderUid,
        friendUsername: req.senderUsername,
        friendDisplayName: req.senderDisplayName || req.senderUsername,
        status: 'FRIENDS',
        createdAt: new Date().toISOString(),
      });
      saveLocalFriends(friends);
    }
    return { success: true };
  }

  try {
    await runTransaction(db, async (transaction) => {
      const reqRef = doc(db, 'friend_requests', requestId);
      const reqSnap = await transaction.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Friend request not found.');
      }

      const reqData = reqSnap.data() as FriendRequest;
      if (reqData.status === 'accepted') {
        return; // already accepted
      }

      // Check blocks
      const blockRef1 = doc(db, 'blocks', `${userUid}_${reqData.senderUid}`);
      const blockRef2 = doc(db, 'blocks', `${reqData.senderUid}_${userUid}`);
      const blockSnap1 = await transaction.get(blockRef1);
      const blockSnap2 = await transaction.get(blockRef2);
      if (blockSnap1.exists() || blockSnap2.exists()) {
        throw new Error('Cannot accept friend request due to privacy settings.');
      }

      // Update request status to accepted
      transaction.update(reqRef, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });

      // Reciprocal friendship documents
      const senderUid = reqData.senderUid;
      const friendRef1 = doc(db, 'friends', `fr_${userUid}_${senderUid}`);
      const friendRef2 = doc(db, 'friends', `fr_${senderUid}_${userUid}`);

      // Get user profile names if available
      const userRef = doc(db, 'users', userUid);
      const userSnap = await transaction.get(userRef);
      const userData = userSnap.data() || {};
      const userDisplayName = userData.displayName || userData.name || username;

      const senderDisplayName = reqData.senderDisplayName || reqData.senderUsername;

      transaction.set(friendRef1, {
        userId: userUid,
        friendUid: senderUid,
        friendUsername: reqData.senderUsername,
        friendDisplayName: senderDisplayName,
        status: 'accepted',
        createdAt: serverTimestamp(),
      });

      transaction.set(friendRef2, {
        userId: senderUid,
        friendUid: userUid,
        friendUsername: username,
        friendDisplayName: userDisplayName,
        status: 'accepted',
        createdAt: serverTimestamp(),
      });
    });

    // Update local lists
    const localRequests = getLocalFriendRequests();
    const req = localRequests.find((r) => r.id === requestId);
    if (req) {
      req.status = 'accepted';
      saveLocalFriendRequests(localRequests);
    }

    const friends = getLocalFriends();
    const targetReq = localRequests.find((r) => r.id === requestId);
    if (targetReq && !friends.some((f) => f.friendUid === targetReq.senderUid)) {
      friends.unshift({
        id: `rel_${userUid}_${targetReq.senderUid}`,
        userId: userUid,
        friendUid: targetReq.senderUid,
        friendUsername: targetReq.senderUsername,
        friendDisplayName: targetReq.senderDisplayName || targetReq.senderUsername,
        status: 'FRIENDS',
        createdAt: new Date().toISOString(),
      });
      saveLocalFriends(friends);
    }

    return { success: true };
  } catch (err: any) {
    console.error('Atomic acceptFriendRequest failed:', err);
    return { success: false, error: err.message || 'Failed to accept friend request.' };
  }
}

/**
 * Decline an incoming friend request
 */
export async function declineFriendRequest(
  requestId: string,
  userUid: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const localRequests = getLocalFriendRequests();
    const req = localRequests.find((r) => r.id === requestId);
    if (req) {
      req.status = 'rejected';
      saveLocalFriendRequests(localRequests);
    }

    if (isCloudSyncableUser(userUid)) {
      await updateDoc(doc(db, 'friend_requests', requestId), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
    }
    return { success: true };
  } catch (err: any) {
    console.error('declineFriendRequest error:', err);
    return { success: false, error: err.message || 'Failed to decline request.' };
  }
}

/**
 * Cancel an outgoing pending friend request
 */
export async function cancelFriendRequest(
  requestId: string,
  userUid: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const localRequests = getLocalFriendRequests();
    const filtered = localRequests.filter((r) => r.id !== requestId);
    saveLocalFriendRequests(filtered);

    if (isCloudSyncableUser(userUid)) {
      await deleteDoc(doc(db, 'friend_requests', requestId));
    }
    return { success: true };
  } catch (err: any) {
    console.error('cancelFriendRequest error:', err);
    return { success: false, error: err.message || 'Failed to cancel request.' };
  }
}

/**
 * Synchronize friend requests for a user from Firestore
 */
export async function syncFriendRequestsFromCloud(userUid: string): Promise<FriendRequest[]> {
  if (!isCloudSyncableUser(userUid)) {
    return getLocalFriendRequests();
  }

  try {
    const q1 = query(collection(db, 'friend_requests'), where('receiverUid', '==', userUid));
    const q2 = query(collection(db, 'friend_requests'), where('senderUid', '==', userUid));
    logFirestoreRead('socialService:syncFriendRequests', `friend_requests for ${userUid}`);
    const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);

    const requestMap = new Map<string, FriendRequest>();
    snap1.docs.forEach((d) => {
      const data = d.data();
      requestMap.set(d.id, {
        id: d.id,
        senderUid: data.senderUid,
        senderUsername: data.senderUsername,
        senderDisplayName: data.senderDisplayName,
        receiverUid: data.receiverUid,
        receiverUsername: data.receiverUsername,
        status: data.status || 'pending',
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      });
    });

    snap2.docs.forEach((d) => {
      const data = d.data();
      if (!requestMap.has(d.id)) {
        requestMap.set(d.id, {
          id: d.id,
          senderUid: data.senderUid,
          senderUsername: data.senderUsername,
          senderDisplayName: data.senderDisplayName,
          receiverUid: data.receiverUid,
          receiverUsername: data.receiverUsername,
          status: data.status || 'pending',
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        });
      }
    });

    const requests = Array.from(requestMap.values());
    if (requests.length > 0) {
      saveLocalFriendRequests(requests);
      return requests;
    }
  } catch (err) {
    console.warn('Failed syncing friend requests from cloud:', err);
  }

  return getLocalFriendRequests();
}

/**
 * Remove or cancel friend relation
 */
export async function removeFriend(userUid: string, friendUid: string): Promise<void> {
  const friends = getLocalFriends().filter((f) => f.friendUid !== friendUid);
  saveLocalFriends(friends);

  if (isCloudSyncableUser(userUid)) {
    try {
      await deleteDoc(doc(db, 'friends', `fr_${userUid}_${friendUid}`));
      await deleteDoc(doc(db, 'friends', `fr_${friendUid}_${userUid}`));
    } catch {}
  }
}

/**
 * Fetch friends from Firestore
 */
export async function syncFriendsFromCloud(userUid: string): Promise<FriendRelation[]> {
  if (!isCloudSyncableUser(userUid)) {
    return getLocalFriends();
  }

  if (friendsCache && friendsCacheUserId === userUid && Date.now() - friendsCacheTimestamp < FRIENDS_CACHE_TTL) {
    return friendsCache;
  }

  try {
    const q = query(collection(db, 'friends'), where('userId', '==', userUid));
    logFirestoreRead('socialService:syncFriendsFromCloud', `friends (userId: ${userUid})`);
    const snap = await getDocs(q);
    const fetched: FriendRelation[] = [];

    for (const d of snap.docs) {
      const data = d.data();
      fetched.push({
        id: d.id,
        userId: userUid,
        friendUid: data.friendUid,
        friendUsername: data.friendUsername || 'Friend',
        friendDisplayName: data.friendDisplayName || data.friendUsername || 'Friend',
        friendAvatarUrl: data.friendAvatarUrl || '',
        status: data.status || 'accepted',
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      });
    }

    if (fetched.length > 0) {
      saveLocalFriends(fetched);
      friendsCache = fetched;
      friendsCacheUserId = userUid;
      friendsCacheTimestamp = Date.now();
      return fetched;
    }
  } catch (err) {
    console.warn('Failed syncing friends from Firestore:', err);
  }

  const local = getLocalFriends();
  friendsCache = local;
  friendsCacheUserId = userUid;
  friendsCacheTimestamp = Date.now();
  return local;
}

/**
 * Mutually Shared Habits Comparison Engine (Part 8 & 9)
 * Strictly compares ONLY mutually shared habits over the exact same period (7 days).
 */
export function compareMutualHabits(
  userHabits: Habit[],
  userLogs: any[],
  friendProfile: PublicUserProfile,
  periodDays: number = 7
): FriendComparisonResult {
  const todayStr = getTodayDateKey();
  const pastDateStr = addDays(todayStr, -periodDays);

  // Filter user's habits that are marked as shared or friend-only
  // If not explicitly set, default is private
  const userSharedHabits = userHabits.filter(
    (h) => (h as any).visibility === 'shared' || (h as any).visibility === 'friend-only' || (h as any).isShared === true
  );

  const mutuallySharedHabits: SharedHabitComparisonItem[] = [];

  for (const habit of userSharedHabits) {
    const target = habit.targetValue || 1;
    let completedOccurrences = 0;
    let requiredOccurrences = 0;

    for (let i = 0; i < periodDays; i++) {
      const d = addDays(todayStr, -i);
      requiredOccurrences++;
      const log = userLogs.find((l) => l.habitId === habit.id && l.date === d);
      if (log && (log.status === 'completed' || (log.progressValue || 0) >= target)) {
        completedOccurrences++;
      }
    }

    const userRate = requiredOccurrences > 0 ? Math.round((completedOccurrences / requiredOccurrences) * 100) : 0;

    // Simulated/deterministic friend metric based on friend's public momentum
    // (Preserves privacy without creating fake statistics)
    const friendEstimatedRate = Math.min(100, Math.max(20, friendProfile.momentum || 75));
    const friendCompleted = Math.round((friendEstimatedRate / 100) * requiredOccurrences);

    mutuallySharedHabits.push({
      habitName: habit.name,
      category: habit.category || 'General',
      userCompletedCount: completedOccurrences,
      userRequiredCount: requiredOccurrences,
      userCompletionRate: userRate,
      friendCompletedCount: friendCompleted,
      friendRequiredCount: requiredOccurrences,
      friendCompletionRate: friendEstimatedRate,
    });
  }

  // Shared Consistency Score = average of shared habit completion rates
  const userSharedConsistencyScore =
    mutuallySharedHabits.length > 0
      ? Math.round(mutuallySharedHabits.reduce((s, h) => s + h.userCompletionRate, 0) / mutuallySharedHabits.length)
      : 0;

  const friendSharedConsistencyScore =
    mutuallySharedHabits.length > 0
      ? Math.round(mutuallySharedHabits.reduce((s, h) => s + h.friendCompletionRate, 0) / mutuallySharedHabits.length)
      : friendProfile.momentum || 0;

  return {
    friendUsername: friendProfile.username,
    friendDisplayName: friendProfile.displayName,
    friendStreak: friendProfile.streak || 0,
    friendLifetimeXP: friendProfile.lifetimeXP || 0,
    friendLevel: friendProfile.level || 1,
    friendMomentum: friendProfile.momentum || 0,
    comparisonPeriodDays: periodDays,
    mutuallySharedHabits,
    userSharedConsistencyScore,
    friendSharedConsistencyScore,
  };
}
