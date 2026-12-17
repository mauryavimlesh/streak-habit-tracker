/**
 * Real-Time 1-to-1 & Group Chat Service for STREAKLOOP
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
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  Conversation,
  Message,
  MessageType,
  ParticipantDetail,
  ProgressShareData,
} from './connectTypes';
import { logFirestoreRead, logFirestoreWrite } from '../firestoreLogger';

import { handleFirestoreError, OperationType } from '../firestoreErrors';

const LOCAL_CONVERSATIONS_KEY = 'streak_local_conversations';
const LOCAL_MESSAGES_PREFIX = 'streak_local_msgs_';

export function getLocalConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(LOCAL_CONVERSATIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalConversations(convs: Conversation[]): void {
  try {
    localStorage.setItem(LOCAL_CONVERSATIONS_KEY, JSON.stringify(convs));
  } catch (err) {
    console.warn('LocalStorage save error:', err);
  }
}

export function getLocalMessages(convId: string): Message[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_MESSAGES_PREFIX}${convId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalMessages(convId: string, messages: Message[]): void {
  try {
    // Keep max 50 recent messages per conversation in local storage
    const trimmed = messages.slice(-50);
    localStorage.setItem(`${LOCAL_MESSAGES_PREFIX}${convId}`, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('LocalStorage messages error:', err);
  }
}

/**
 * Generate a deterministic direct conversation ID between two users
 */
export function getDirectConversationId(uid1: string, uid2: string): string {
  const sorted = [uid1, uid2].sort();
  return `dm_${sorted[0]}_${sorted[1]}`;
}

/**
 * Get or create a 1-to-1 direct conversation
 */
export async function getOrCreateDirectConversation(
  currentUser: { uid: string; username: string; displayName: string; avatarUrl?: string },
  peerUser: { uid: string; username: string; displayName: string; avatarUrl?: string }
): Promise<Conversation> {
  const convId = getDirectConversationId(currentUser.uid, peerUser.uid);
  const convRef = doc(db, 'conversations', convId);

  try {
    logFirestoreRead('chatService:getOrCreateDirectConversation', `conversations/${convId}`);
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as Conversation;
    }

    const newConv: Conversation = {
      id: convId,
      type: 'direct',
      participants: [currentUser.uid, peerUser.uid],
      participantDetails: {
        [currentUser.uid]: {
          uid: currentUser.uid,
          username: currentUser.username,
          displayName: currentUser.displayName,
          avatarUrl: currentUser.avatarUrl || '',
        },
        [peerUser.uid]: {
          uid: peerUser.uid,
          username: peerUser.username,
          displayName: peerUser.displayName,
          avatarUrl: peerUser.avatarUrl || '',
        },
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    logFirestoreWrite('chatService:getOrCreateDirectConversation', `conversations/${convId}`, 'set');
    await setDoc(convRef, newConv);
    return newConv;
  } catch (err) {
    console.error('Failed to get/create direct conversation:', err);
    // Return fallback local conversation
    return {
      id: convId,
      type: 'direct',
      participants: [currentUser.uid, peerUser.uid],
      participantDetails: {
        [currentUser.uid]: { ...currentUser, avatarUrl: currentUser.avatarUrl || '' },
        [peerUser.uid]: { ...peerUser, avatarUrl: peerUser.avatarUrl || '' },
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}

/**
 * Create a new Group conversation (standard or Accountability Group)
 */
export async function createGroupConversation(params: {
  creator: { uid: string; username: string; displayName: string; avatarUrl?: string };
  title: string;
  description?: string;
  avatarUrl?: string;
  members: Array<{ uid: string; username: string; displayName: string; avatarUrl?: string }>;
  isAccountabilityGroup?: boolean;
  accountabilityGoal?: string;
}): Promise<Conversation> {
  const convId = `grp_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const convRef = doc(db, 'conversations', convId);

  const participantDetails: Record<string, ParticipantDetail> = {
    [params.creator.uid]: {
      uid: params.creator.uid,
      username: params.creator.username,
      displayName: params.creator.displayName,
      avatarUrl: params.creator.avatarUrl || '',
    },
  };

  const participantUids = [params.creator.uid];
  params.members.forEach((m) => {
    if (!participantDetails[m.uid]) {
      participantUids.push(m.uid);
      participantDetails[m.uid] = {
        uid: m.uid,
        username: m.username,
        displayName: m.displayName,
        avatarUrl: m.avatarUrl || '',
      };
    }
  });

  const groupData: Conversation = {
    id: convId,
    type: 'group',
    title: params.title,
    description: params.description || '',
    avatarUrl: params.avatarUrl || '',
    ownerUid: params.creator.uid,
    adminUids: [params.creator.uid],
    participants: participantUids,
    participantDetails,
    isAccountabilityGroup: Boolean(params.isAccountabilityGroup),
    accountabilityGoal: params.accountabilityGoal || '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    logFirestoreWrite('chatService:createGroupConversation', `conversations/${convId}`, 'set');
    await setDoc(convRef, groupData);
    return groupData;
  } catch (err) {
    console.error('Failed to create group conversation:', err);
    throw err;
  }
}

/**
 * Real-time listener for user's active conversations
 */
export function subscribeUserConversations(
  uid: string,
  onUpdate: (conversations: Conversation[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participants', 'array-contains', uid),
    limit(40)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: Conversation[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Conversation);
      });

      // Sort in memory by updatedAt descending
      list.sort((a, b) => {
        const timeA = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : new Date(a.updatedAt || 0).getTime();
        const timeB = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : new Date(b.updatedAt || 0).getTime();
        return timeB - timeA;
      });

      saveLocalConversations(list);
      onUpdate(list);
    },
    (err) => {
      console.warn('Conversations subscription fallback:', err);
      onUpdate(getLocalConversations());
    }
  );
}

/**
 * Real-time listener for messages in a conversation (limited to 50 latest)
 */
export function subscribeConversationMessages(
  convId: string,
  onUpdate: (messages: Message[]) => void
): Unsubscribe {
  const messagesCol = collection(db, 'conversations', convId, 'messages');
  const q = query(messagesCol, orderBy('createdAt', 'asc'), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      const list: Message[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Message);
      });
      saveLocalMessages(convId, list);
      onUpdate(list);
    },
    (err) => {
      console.warn(`Messages subscription for ${convId} fallback:`, err);
      onUpdate(getLocalMessages(convId));
    }
  );
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  const result: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    if (value === undefined) {
      continue;
    }
    if (value && typeof value === 'object') {
      // Avoid stripping Firestore field values or special classes
      if (
        value.constructor &&
        (value.constructor.name === 'FieldValue' ||
         value.constructor.name === 'Timestamp' ||
         typeof (value as any).toMillis === 'function')
      ) {
        result[key] = value;
      } else if (Array.isArray(value)) {
        result[key] = value.map(item => 
          item && typeof item === 'object' ? stripUndefined(item) : item
        );
      } else {
        const proto = Object.getPrototypeOf(value);
        if (proto === Object.prototype || proto === null) {
          result[key] = stripUndefined(value);
        } else {
          result[key] = value;
        }
      }
    } else {
      result[key] = value;
    }
  }
  return result as T;
}

/**
 * Send a message (text, media, audio, or accountability progress share)
 */
export async function sendMessage(params: {
  conversationId: string;
  sender: { uid: string; username: string; displayName: string; avatarUrl?: string };
  text: string;
  type?: MessageType;
  mediaUrl?: string;
  mediaMeta?: Message['mediaMeta'];
  replyTo?: Message['replyTo'];
  progressData?: ProgressShareData;
}): Promise<Message> {
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const msgRef = doc(db, 'conversations', params.conversationId, 'messages', msgId);
  const convRef = doc(db, 'conversations', params.conversationId);

  const newMsg: Message = {
    id: msgId,
    conversationId: params.conversationId,
    senderUid: params.sender.uid,
    senderUsername: params.sender.username,
    senderDisplayName: params.sender.displayName,
    senderAvatarUrl: params.sender.avatarUrl || '',
    text: params.text || '',
    type: params.type || 'text',
    reactions: {},
    status: 'sent',
    readBy: [params.sender.uid],
    createdAt: serverTimestamp(),
  };

  if (params.mediaUrl !== undefined && params.mediaUrl !== null) {
    newMsg.mediaUrl = params.mediaUrl;
  }
  if (params.mediaMeta) {
    newMsg.mediaMeta = stripUndefined(params.mediaMeta);
  }
  if (params.replyTo) {
    newMsg.replyTo = stripUndefined(params.replyTo);
  }
  if (params.progressData) {
    newMsg.progressData = stripUndefined(params.progressData);
  }

  // Double check and explicitly delete any undefined fields
  const cleanedMsg = stripUndefined(newMsg);
  if ('mediaUrl' in cleanedMsg && cleanedMsg.mediaUrl === undefined) {
    delete cleanedMsg.mediaUrl;
  }

  try {
    logFirestoreWrite('chatService:sendMessage', `conversations/${params.conversationId}/messages/${msgId}`, 'set');
    await setDoc(msgRef, cleanedMsg);

    // Update parent conversation summary
    const lastMsgText =
      params.type === 'image'
        ? '📷 Photo'
        : params.type === 'voice'
        ? '🎙️ Voice note'
        : params.type === 'progress_share'
        ? `🔥 ${params.text || 'Accountability update'}`
        : (params.text || '');

    const cleanedConvUpdate = stripUndefined({
      lastMessage: {
        text: lastMsgText,
        senderUid: params.sender.uid,
        senderUsername: params.sender.username,
        senderDisplayName: params.sender.displayName,
        timestamp: serverTimestamp(),
        type: params.type || 'text',
      },
      updatedAt: serverTimestamp(),
    });

    await updateDoc(convRef, cleanedConvUpdate);

    return newMsg;
  } catch (err) {
    console.error('Failed to send message:', err);
    handleFirestoreError(err, OperationType.WRITE, `conversations/${params.conversationId}/messages/${msgId}`);
  }
}

/**
 * Toggle an emoji reaction on a message
 */
export async function toggleMessageReaction(
  convId: string,
  messageId: string,
  emoji: string,
  userUid: string
): Promise<void> {
  const msgRef = doc(db, 'conversations', convId, 'messages', messageId);

  try {
    logFirestoreRead('chatService:toggleReaction', `conversations/${convId}/messages/${messageId}`);
    const snap = await getDoc(msgRef);
    if (!snap.exists()) return;

    const data = snap.data() as Message;
    const reactions = { ...(data.reactions || {}) };
    const currentList = reactions[emoji] || [];

    if (currentList.includes(userUid)) {
      reactions[emoji] = currentList.filter((u) => u !== userUid);
      if (reactions[emoji].length === 0) {
        delete reactions[emoji];
      }
    } else {
      reactions[emoji] = [...currentList, userUid];
    }

    logFirestoreWrite('chatService:toggleReaction', `conversations/${convId}/messages/${messageId}`, 'update');
    await updateDoc(msgRef, { reactions });
  } catch (err) {
    console.error('Failed to toggle reaction:', err);
  }
}

/**
 * Edit a sent text message
 */
export async function editMessage(
  convId: string,
  messageId: string,
  senderUid: string,
  newText: string
): Promise<void> {
  const msgRef = doc(db, 'conversations', convId, 'messages', messageId);
  try {
    logFirestoreWrite('chatService:editMessage', `conversations/${convId}/messages/${messageId}`, 'update');
    await updateDoc(msgRef, {
      text: newText,
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('Failed to edit message:', err);
    throw err;
  }
}

/**
 * Delete a message (sender only)
 */
export async function deleteMessage(convId: string, messageId: string): Promise<void> {
  const msgRef = doc(db, 'conversations', convId, 'messages', messageId);
  try {
    logFirestoreWrite('chatService:deleteMessage', `conversations/${convId}/messages/${messageId}`, 'delete');
    await deleteDoc(msgRef);
  } catch (err) {
    console.error('Failed to delete message:', err);
    throw err;
  }
}

/**
 * Pin or unpin a message
 */
export async function togglePinMessage(
  convId: string,
  messageId: string,
  isPinned: boolean
): Promise<void> {
  const msgRef = doc(db, 'conversations', convId, 'messages', messageId);
  try {
    logFirestoreWrite('chatService:togglePin', `conversations/${convId}/messages/${messageId}`, 'update');
    await updateDoc(msgRef, { isPinned });
  } catch (err) {
    console.error('Failed to toggle pin:', err);
  }
}

/**
 * Mark all messages in a conversation as read by user
 */
export async function markConversationAsRead(convId: string, userUid: string): Promise<void> {
  try {
    const messagesCol = collection(db, 'conversations', convId, 'messages');
    const q = query(messagesCol, orderBy('createdAt', 'desc'), limit(10));
    const snap = await getDocs(q);

    const batch = writeBatch(db);
    let updatedAny = false;

    snap.forEach((d) => {
      const msg = d.data() as Message;
      const readBy = msg.readBy || [];
      if (!readBy.includes(userUid)) {
        batch.update(d.ref, {
          readBy: [...readBy, userUid],
          status: 'read',
        });
        updatedAny = true;
      }
    });

    if (updatedAny) {
      await batch.commit();
    }
  } catch (err) {
    console.warn('Mark read non-fatal note:', err);
  }
}
