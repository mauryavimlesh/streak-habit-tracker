/**
 * STREAKLOOP Connect, Social, Chat & Realtime Communication Types
 */

export type FriendshipStatus =
  | 'NOT_CONNECTED'
  | 'REQUEST_SENT'
  | 'REQUEST_RECEIVED'
  | 'FRIENDS'
  | 'BLOCKED';

export interface UserPrivacySettings {
  allowDiscovery: 'everyone' | 'friends_only' | 'nobody';
  whoCanSendFriendRequests: 'everyone' | 'mutual' | 'nobody';
  whoCanMessage: 'everyone' | 'friends_only';
  whoCanCall: 'everyone' | 'friends_only';
  whoCanAddToGroups: 'everyone' | 'friends_only';
  showOnlineStatus: boolean;
  showLastSeen: boolean;
  showStreak: boolean;
  showXP: boolean;
  showAchievements: boolean;
  whoCanSeeStreak?: 'everyone' | 'friends_only' | 'nobody';
  whoCanSeeXP?: 'everyone' | 'friends_only' | 'nobody';
  whoCanSeeAchievements?: 'everyone' | 'friends_only' | 'nobody';
}

export const DEFAULT_PRIVACY_SETTINGS: UserPrivacySettings = {
  allowDiscovery: 'everyone',
  whoCanSendFriendRequests: 'everyone',
  whoCanMessage: 'everyone',
  whoCanCall: 'friends_only',
  whoCanAddToGroups: 'friends_only',
  showOnlineStatus: true,
  showLastSeen: false,
  showStreak: true,
  showXP: true,
  showAchievements: true,
  whoCanSeeStreak: 'everyone',
  whoCanSeeXP: 'everyone',
  whoCanSeeAchievements: 'everyone',
};

export interface PublicProfile {
  uid: string;
  username: string;
  normalizedUsername: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
  streak: number;
  lifetimeXP: number;
  level: number;
  createdAt?: string;
  lastActive?: string;
  isOnline?: boolean;
  privacy?: Partial<UserPrivacySettings>;
}

export interface FriendRequestItem {
  id: string;
  senderUid: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarUrl?: string;
  receiverUid: string;
  receiverUsername: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: any;
  updatedAt?: any;
}

export interface FriendItem {
  id: string;
  userId: string;
  friendUid: string;
  friendUsername: string;
  friendDisplayName: string;
  friendAvatarUrl?: string;
  friendStreak: number;
  friendLifetimeXP: number;
  isOnline?: boolean;
  createdAt: any;
}

export type ConversationType = 'direct' | 'group';

export interface ParticipantDetail {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  participants: string[];
  participantDetails: Record<string, ParticipantDetail>;
  title?: string;
  description?: string;
  avatarUrl?: string;
  ownerUid?: string;
  adminUids?: string[];
  isAccountabilityGroup?: boolean;
  accountabilityGoal?: string;
  lastMessage?: {
    text: string;
    senderUid: string;
    senderUsername: string;
    senderDisplayName: string;
    timestamp: any;
    type: MessageType;
  };
  unreadCount?: number;
  createdAt: any;
  updatedAt: any;
}

export type MessageType =
  | 'text'
  | 'image'
  | 'voice'
  | 'file'
  | 'system'
  | 'progress_share';

export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface ProgressShareData {
  type: 'habit_completed' | 'streak_record' | 'timer_session' | 'goal_milestone';
  title: string;
  detail: string;
  streak?: number;
  xpEarned?: number;
  durationMinutes?: number;
  date: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderUid: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarUrl?: string;
  text: string;
  type: MessageType;
  mediaUrl?: string;
  mediaMeta?: {
    duration?: number;
    size?: number;
    mimeType?: string;
    name?: string;
  };
  replyTo?: {
    id: string;
    text: string;
    senderUsername: string;
  };
  reactions?: Record<string, string[]>; // emoji -> array of uids
  status: MessageStatus;
  readBy?: string[];
  isEdited?: boolean;
  isPinned?: boolean;
  progressData?: ProgressShareData;
  createdAt: any;
  updatedAt?: any;
}

export type CallType = 'voice' | 'video';
export type CallStatus =
  | 'ringing'
  | 'connected'
  | 'ended'
  | 'rejected'
  | 'missed'
  | 'busy';

export interface CallSession {
  id: string;
  callerUid: string;
  callerUsername: string;
  callerDisplayName: string;
  callerAvatarUrl?: string;
  receiverUid: string;
  receiverUsername: string;
  receiverDisplayName: string;
  receiverAvatarUrl?: string;
  type: CallType;
  status: CallStatus;
  offer?: RTCSessionDescriptionInit;
  answer?: RTCSessionDescriptionInit;
  callerCandidates?: RTCIceCandidateInit[];
  receiverCandidates?: RTCIceCandidateInit[];
  durationSeconds?: number;
  startedAt?: any;
  endedAt?: any;
  createdAt: any;
  updatedAt?: any;
}

export interface CallHistoryItem {
  id: string;
  userId: string;
  peerUid: string;
  peerUsername: string;
  peerDisplayName: string;
  peerAvatarUrl?: string;
  direction: 'incoming' | 'outgoing';
  type: CallType;
  status: 'completed' | 'missed' | 'declined';
  durationSeconds: number;
  timestamp: any;
}

export interface UserBlock {
  id: string;
  blockerUid: string;
  blockedUid: string;
  blockedUsername: string;
  createdAt: any;
}

export type ReportCategory =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'sexual_content'
  | 'scam'
  | 'impersonation'
  | 'other';

export interface UserReport {
  id: string;
  reporterUid: string;
  reportedUid: string;
  reportedUsername: string;
  targetType: 'user' | 'message' | 'group' | 'call';
  targetId?: string;
  category: ReportCategory;
  description: string;
  createdAt: any;
}
