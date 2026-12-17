import type { RemoteParticipantData } from './RemoteParticipantTile';

export const MAX_PRIVATE_GROUP_MEMBERS = 12;

export type StudyRoomMode = 'silent' | 'discussion' | 'pomodoro';

export interface MemberPrivacySettings {
  showStudyDuration: boolean;
  showConsistency: boolean;
  showCurrentSubject: boolean;
}

export interface ConnectUserProfile {
  id: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  isOnline: boolean;
  isFocusing: boolean;
  currentSubject?: string;
  studyMinutesToday?: number;
  studyMinutesWeek?: number;
  streakDays?: number;
  consistencyPercent?: number; // 0..100
  recentDaysCompleted?: boolean[]; // last 14 days
  privacy: MemberPrivacySettings;
}

export interface PrivateStudyGroup {
  id: string;
  name: string;
  memberIds: string[];
  membersPreview: Array<{ id: string; name: string; avatarUrl?: string; isOnline: boolean }>;
  maxMembers?: number; // capped at 12
  activeRoomId?: string;
  activeRoomMode?: StudyRoomMode;
  activeStudyingCount: number;
  lastMessagePreview?: string;
  isPinned?: boolean;
  isLocked?: boolean;
  hostId: string;
}

export interface GroupChatMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string;
  text: string;
  createdAtLabel: string;
  isPinned?: boolean;
  youtubeUrl?: string;
}

export interface StreakVideoComment {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  text: string;
  videoTimestampSeconds?: number;
  createdAtLabel: string;
}

export interface WatchTogetherState {
  rawUrl?: string;
  videoId: string;
  embedUrl: string;
  startSeconds: number;
  sharedByName?: string;
  isPlaying?: boolean;
}

export interface PomodoroSyncState {
  phase: 'focus' | 'break';
  remainingSeconds: number;
  totalSeconds: number;
  round: number;
  totalRounds: number;
  isRunning: boolean;
}

export interface ConnectRoomState {
  roomId: string;
  groupId: string;
  groupName: string;
  mode: StudyRoomMode;
  isLocked: boolean;
  hostId: string;
  participants: RemoteParticipantData[];
  watchTogether?: WatchTogetherState | null;
  pomodoro?: PomodoroSyncState | null;
}

export interface RejoinTarget {
  roomId: string;
  groupId: string;
  groupName: string;
  mode: StudyRoomMode;
  activeCount: number;
}

export type ReportCategory =
  | 'harassment'
  | 'spam'
  | 'inappropriate_media'
  | 'impersonation'
  | 'other';

export interface ReportSubmission {
  targetType: 'participant' | 'message' | 'comment';
  targetId: string;
  targetName?: string;
  category: ReportCategory;
  details: string;
}

export function canAddMemberToGroup(
  memberIds: readonly string[],
  candidateId: string,
  maxMembers = MAX_PRIVATE_GROUP_MEMBERS
): { allowed: boolean; reason?: string } {
  const effectiveCap = Math.min(MAX_PRIVATE_GROUP_MEMBERS, Math.max(1, maxMembers));
  if (!candidateId.trim()) {
    return { allowed: false, reason: 'Invalid user ID.' };
  }
  if (memberIds.includes(candidateId)) {
    return { allowed: false, reason: 'Friend is already in this private group.' };
  }
  if (memberIds.length >= effectiveCap) {
    return {
      allowed: false,
      reason: `Private groups are capped at ${effectiveCap} friends.`,
    };
  }
  return { allowed: true };
}

export interface RedactedProfileView {
  id: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  isOnline: boolean;
  isFocusing: boolean;
  subjectLabel: string | null;
  studyMinutesToday: number | null;
  studyMinutesWeek: number | null;
  streakDays: number | null;
  consistencyPercent: number | null;
  recentDaysCompleted: boolean[] | null;
}

export function redactProfileByPrivacy(
  profile: ConnectUserProfile,
  isSelf = false
): RedactedProfileView {
  const showSubject = isSelf || profile.privacy.showCurrentSubject;
  const showDuration = isSelf || profile.privacy.showStudyDuration;
  const showConsistency = isSelf || profile.privacy.showConsistency;

  return {
    id: profile.id,
    name: profile.name,
    username: profile.username,
    avatarUrl: profile.avatarUrl,
    isOnline: profile.isOnline,
    isFocusing: profile.isFocusing,
    subjectLabel: showSubject ? (profile.currentSubject ?? null) : null,
    studyMinutesToday: showDuration ? (profile.studyMinutesToday ?? 0) : null,
    studyMinutesWeek: showDuration ? (profile.studyMinutesWeek ?? 0) : null,
    streakDays: showConsistency ? (profile.streakDays ?? 0) : null,
    consistencyPercent: showConsistency ? (profile.consistencyPercent ?? 0) : null,
    recentDaysCompleted: showConsistency ? (profile.recentDaysCompleted ?? []) : null,
  };
}
