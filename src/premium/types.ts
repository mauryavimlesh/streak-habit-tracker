export type PremiumTab = 'habits' | 'focus' | 'social' | 'leaderboard';

export type HabitAccentTheme =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'orange'
  | 'cyan'
  | 'rose';

export type HabitIconKey =
  | 'activity'
  | 'coffee'
  | 'droplet'
  | 'pencil'
  | 'timer'
  | 'book'
  | 'atom'
  | 'dumbbell'
  | 'flame'
  | 'heart'
  | 'moon'
  | 'sun'
  | 'brain'
  | 'sparkles';

export interface HeatmapCell {
  date: string; // YYYY-MM-DD
  level: 0 | 1 | 2 | 3 | 4;
  value?: number;
  label?: string;
}

export interface PremiumHabitItem {
  id: string;
  name: string;
  icon: HabitIconKey;
  theme: HabitAccentTheme;
  completedToday: boolean;
  /** Up to 70 recent days ordered oldest -> newest (10 cols x 7 rows) */
  recentCells: HeatmapCell[];
  currentStreak?: number;
}

export interface HabitSessionItem {
  id: string;
  dateLabel: string; // e.g. "Today", "Yesterday", "Dec 12"
  durationLabel: string; // e.g. "45 min"
}

export interface PremiumHabitDetail {
  id: string;
  name: string;
  icon: HabitIconKey;
  theme: HabitAccentTheme;
  /** 140 days (20 weeks x 7 days, Mon-Sun) ordered oldest -> newest */
  weeksCells: HeatmapCell[];
  periodLabel: string; // e.g. "Last 20 weeks"
  canGoNextPeriod?: boolean;
  currentStreak: number;
  bestStreak: number;
  totalCheckIns: number;
  sinceLabel: string; // e.g. "Since August"
  avgDuration: number;
  durationUnitLabel?: string; // e.g. "Minutes"
  weeklyGoalPercent: number; // 0..100
  recentSessions: HabitSessionItem[];
}

export type SocialSubTab = 'friends' | 'rooms' | 'challenges';

export interface PremiumLiveRoom {
  id: string;
  title: string;
  participantCount: number;
  participantAvatars: Array<{ id: string; name: string; avatarUrl?: string }>;
  isLive: boolean;
  subject?: string;
}

export interface PremiumSocialFriend {
  id: string;
  name: string;
  avatarUrl?: string;
  statusText: string; // e.g. "Physics", "Offline"
  isOnline: boolean;
  isFocusing?: boolean;
  focusMinutes?: number;
}

export interface PremiumChallengeItem {
  id: string;
  title: string;
  participantsCount: number;
  progressLabel: string;
  joined: boolean;
}

export interface FocusSubjectOption {
  id: string;
  name: string;
  icon?: HabitIconKey;
}

export type LeaderboardScope = 'global' | 'friends' | 'regional' | 'college';

export interface LeaderboardEntry {
  id: string;
  rank: number;
  name: string;
  avatarUrl?: string;
  xp: number;
  isCurrentUser?: boolean;
}

export interface TimeframeOption {
  id: string;
  label: string;
}
