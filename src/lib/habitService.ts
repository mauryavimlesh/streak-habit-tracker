import {fresh,fullStamp,invalidate,readOnce} from './readBudget';
import {recentSnapshot} from './readWindow';
import {getTodayDateKey} from './dateUtils';
import { db } from './firebase';
import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, setDoc, 
  deleteDoc, 
  getDocs, 
  getDoc,
  query, 
  where, 
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
  onSnapshot,
} from 'firebase/firestore';
import { 
  trackHabitCreated, 
  trackHabitCompleted, 
  trackHabitDeleted,
  trackHabitEdited,
  trackHabitUncompleted
} from './analyticsService';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import { isCloudSyncableUser, isGuestRecord } from './authUtils';
import { logFirestoreRead, logFirestoreWrite } from './firestoreLogger';

export type HabitFrequency = 'daily' | 'selected_days' | 'weekly' | 'custom';
export type TargetType = 'binary' | 'count' | 'duration' | 'quantity';

export interface HabitLog {
  id?: string;
  habitId: string;
  userId: string;
  date: string; // YYYY-MM-DD
  status: 'completed' | 'skipped' | 'failed' | 'in_progress' | 'partial' | 'missed' | 'not_started';
  progressValue?: number;
  targetValue?: number; // Snapshot of target at the time of logging
  minimumTarget?: number; // Snapshot of minimum required target at the time of logging
  targetUnit?: string;
  note?: string;
  reflection?: string;
  completedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface Habit {
  id?: string;
  userId: string;
  name: string;
  description?: string;
  category: string;
  icon: string;
  color: string;
  frequencyType: HabitFrequency;
  frequencyValue: string[];
  frequency?: HabitFrequency; // Alias for frequencyType
  scheduleDays?: number[]; // Numeric day of week 0=Sun, 1=Mon, ..., 6=Sat
  targetType: TargetType;
  targetValue: number;
  targetUnit?: string;
  minimumTarget?: number; // Minimum required completion value to count for streak
  reminderTime?: string;
  sleepBedtime?: string;
  sleepWakeTime?: string;
  isShared?: boolean; // Shared with accountability partners
  visibility?: 'private' | 'shared';
  archived?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

const LOCAL_HABITS_KEY = 'streak_habits_v1';
const LOCAL_LOGS_KEY = 'streak_habit_logs_v1';
const GUEST_DATA_KEY = 'streak_guest_data';

// Deduplicate habits by ID and by name (case-insensitive)
export function deduplicateHabits(habits: Habit[]): Habit[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const result: Habit[] = [];

  for (const habit of habits) {
    if (!habit || !habit.name) continue;
    const nameKey = habit.name.trim().toLowerCase();

    if (habit.id && seenIds.has(habit.id)) {
      continue;
    }
    if (seenNames.has(nameKey)) {
      continue;
    }

    if (habit.id) seenIds.add(habit.id);
    seenNames.add(nameKey);
    result.push(habit);
  }

  return result;
}

function updateGuestNamespaceField(field: 'habits' | 'habitLogs', value: any) {
  try {
    const raw = localStorage.getItem(GUEST_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (value.some((record: {userId?: string}) => !isGuestRecord(record.userId))) return;
      parsed[field] = value;
      parsed.updatedAt = new Date().toISOString();
      localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Ignore
  }
}

export function readLocalHabits(): Habit[] {
  try {
    const raw = localStorage.getItem(LOCAL_HABITS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return deduplicateHabits(parsed);
      }
    }
    
    // Check inside streak_guest_data namespace
    const guestRaw = localStorage.getItem(GUEST_DATA_KEY);
    if (guestRaw) {
      const parsed = JSON.parse(guestRaw);
      if (Array.isArray(parsed.habits) && parsed.habits.length > 0) {
        const clean = deduplicateHabits(parsed.habits);
        saveLocalHabits(clean);
        return clean;
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveLocalHabits(habits: Habit[]): void {
  try {
    const clean = deduplicateHabits(habits);
    localStorage.setItem(LOCAL_HABITS_KEY, JSON.stringify(clean));
    updateGuestNamespaceField('habits', clean);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('streak_habits_updated', { detail: clean }));
    }
  } catch {
    // Ignore storage quota
  }
}

export function readLocalLogs(): HabitLog[] {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    if (raw) return JSON.parse(raw);

    const guestRaw = localStorage.getItem(GUEST_DATA_KEY);
    if (guestRaw) {
      const parsed = JSON.parse(guestRaw);
      if (Array.isArray(parsed.habitLogs) && parsed.habitLogs.length > 0) {
        return parsed.habitLogs;
      }
    }

    return [];
  } catch {
    return [];
  }
}

const MAX_LOCAL_LOGS = 500;

export function saveLocalLogs(logs: HabitLog[]): void {
  try {
    const capped = logs.length > MAX_LOCAL_LOGS
      ? [...logs].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, MAX_LOCAL_LOGS)
      : logs;
    localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(capped));
    updateGuestNamespaceField('habitLogs', capped);
  } catch {
    // Ignore localStorage quota overflow — IndexedDB cache still persists logs
  }
}

// Habit CRUD
export const createHabit = async (habitData: Omit<Habit, 'id' | 'createdAt' | 'updatedAt'>) => {
  const trimmedName = (habitData.name || '').trim();
  if (!trimmedName) {
    throw new Error('Habit title is required.');
  }

  // Prevent duplicate creation if an identical habit name already exists
  const existingHabits = readLocalHabits();
  const duplicate = existingHabits.find(
    (h) => h.name && h.name.trim().toLowerCase() === trimmedName.toLowerCase()
  );
  if (duplicate && duplicate.id) {
    return duplicate.id;
  }

  const isCloud = isCloudSyncableUser(habitData.userId);
  const newHabitDocRef = isCloud ? doc(collection(db, 'habits')) : null;
  const stableId = newHabitDocRef
    ? newHabitDocRef.id
    : typeof crypto !== 'undefined' && crypto.randomUUID 
      ? `habit_${crypto.randomUUID()}` 
      : `habit_${Date.now()}_${Math.random().toString(36).substring(2, 9)}_${Math.random().toString(36).substring(2, 9)}`;

  const newHabit: Habit = {
    ...habitData,
    name: trimmedName,
    id: stableId,
    archived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Immediately store in local cache
  const local = readLocalHabits();
  local.unshift(newHabit);
  saveLocalHabits(local);

  if (isCloud && newHabitDocRef) {
    try {
      await setDoc(newHabitDocRef, {
        ...habitData,
        name: trimmedName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      clearHabitCaches();
      return stableId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'habits');
    }
  }

  trackHabitCreated(habitData.category, habitData.frequencyType);
  return stableId;
};

let habitsOwner = '';
let logsOwner = '';
let habitsMemoryCache: Habit[] | null = null;
let habitsCacheTimestamp = 0;
const CACHE_TTL = 5 * 60 * 1000;

export const clearHabitCaches = () => {
  invalidate(habitsOwner,'Habits');
  invalidate(logsOwner,'Habit logs');
  try{localStorage.removeItem('streak.fullLogs.'+logsOwner)}catch{}
  habitsMemoryCache = null;
  habitLogsMemoryCache = null;
};

export const getUserHabits = async (userId: string, force = false): Promise<Habit[]> => {
  const local = readLocalHabits();
  
  if (!isCloudSyncableUser(userId)) {
    return deduplicateHabits(local);
  }

  const day=getTodayDateKey();
  if(!force&&fresh(userId,'Habits',day,local))return deduplicateHabits(local);
  if (!force && habitsOwner === userId && habitsMemoryCache && Date.now() - habitsCacheTimestamp < CACHE_TTL) {
    return habitsMemoryCache;
  }

  try {
    const q = query(
      collection(db, 'habits'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    logFirestoreRead('habitService:getUserHabits', `habits (userId: ${userId})`);
    const snapshot = await readOnce(userId,'Habits',force?'refresh':'all',()=>getDocs(q));
    const rawFirestoreHabits = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Habit));

    // Reading a dashboard must never delete or overwrite another account's data.
    if (!isCloudSyncableUser(userId)) return [];
    const firestoreHabits = deduplicateHabits(rawFirestoreHabits);
    habitsOwner = userId;
    habitsMemoryCache = null;
    if (firestoreHabits.length > 0) {
      // Clean, single-source-of-truth habits from Firestore
      const clean = deduplicateHabits(firestoreHabits);
      localStorage.setItem(`streak_habits_initialized_${userId}`, 'true');
      habitsMemoryCache = clean;
      habitsCacheTimestamp = Date.now();
      saveLocalHabits(clean);
      fullStamp(userId,'Habits',day,snapshot.metadata);
      return clean;
    } else {
      const isInitialized = localStorage.getItem(`streak_habits_initialized_${userId}`);
      if (isInitialized) {
        habitsMemoryCache = [];
        habitsCacheTimestamp = Date.now();
        saveLocalHabits([]);
        return [];
      }
      return deduplicateHabits(local);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'habits');
    return deduplicateHabits(local);
  }
};

export const updateHabit = async (habitId: string, updates: Partial<Habit>) => {
  let local = readLocalHabits();
  let index = local.findIndex(h => h.id === habitId);
  if (index === -1 && (updates.sleepBedtime || updates.sleepWakeTime)) {
    const sleepHabit = local.find(h => h.name.toLowerCase().includes('sleep') || h.icon === 'moon');
    if (sleepHabit) {
      index = local.findIndex(h => h.id === sleepHabit.id);
    }
  }

  let isCloudSynced = false;
  let actualUserId = 'local';
  if (index !== -1) {
    actualUserId = local[index].userId || 'local';
    isCloudSynced = isCloudSyncableUser(actualUserId);
    local[index] = { ...local[index], ...updates, updatedAt: new Date().toISOString() };
    saveLocalHabits(local);
  } else {
    // If not found, add updated habit object to local
    local.push({
      id: habitId,
      userId: updates.userId || 'local',
      name: updates.name || 'Habit',
      category: updates.category || 'health',
      frequencyType: updates.frequencyType || 'daily',
      frequencyValue: updates.frequencyValue || [],
      targetType: updates.targetType || 'count',
      targetValue: updates.targetValue || 1,
      icon: updates.icon || 'moon',
      color: updates.color || 'indigo',
      ...updates,
      updatedAt: new Date().toISOString(),
    } as Habit);
    saveLocalHabits(local);
  }

  // If target was updated, synchronously synchronize today's log without corrupting historical past records
  if (updates.targetValue !== undefined || updates.minimumTarget !== undefined) {
    try {
      const { getTodayDateKey } = await import('./dateUtils');
      const todayStr = getTodayDateKey();
      const localLogs = readLocalLogs();
      const todayLogIdx = localLogs.findIndex((l) => l.habitId === habitId && l.date === todayStr);
      if (todayLogIdx !== -1) {
        const todayLog = localLogs[todayLogIdx];
        const newTarget = updates.targetValue ?? todayLog.targetValue ?? 1;
        const newMin = updates.minimumTarget ?? updates.targetValue ?? todayLog.minimumTarget ?? newTarget;
        const currentProgress = todayLog.progressValue ?? 0;
        const isNowDone = currentProgress >= newMin;
        const newStatus = isNowDone ? 'completed' : (currentProgress > 0 ? 'in_progress' : 'not_started');
        localLogs[todayLogIdx] = {
          ...todayLog,
          targetValue: newTarget,
          minimumTarget: newMin,
          targetUnit: updates.targetUnit ?? todayLog.targetUnit,
          status: newStatus as any,
          completedAt: isNowDone ? (todayLog.completedAt || new Date().toISOString()) : undefined,
          updatedAt: new Date().toISOString(),
        };
        saveLocalLogs(localLogs);
      }
    } catch {
      // ignore
    }
  }

  if (isCloudSynced && !habitId.startsWith('temp_habit_')) {
    try {
      const targetDocId = habitId.startsWith('default-') ? `${actualUserId}_${habitId}` : habitId;
      const habitRef = doc(db, 'habits', targetDocId);
      await updateDoc(habitRef, {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `habits/${habitId}`);
    }
  }
  
  clearHabitCaches();
  if (updates.name || updates.category || updates.frequencyType) {
    trackHabitEdited(updates.category);
  }
};

export const deleteHabit = async (habitId: string, userId?: string) => {
  const local = readLocalHabits();
  const filtered = local.filter((h) => h.id !== habitId);
  saveLocalHabits(filtered);
  localStorage.setItem('streak_habits_initialized', 'true');
  clearHabitCaches();

  // For historical analytics integrity (Test 11), retain completed historical logs:
  // We only remove uncompleted/pending logs of the deleted habit, preserving completed days for analytics
  const localLogs = readLocalLogs();
  const updatedLogs = localLogs.filter((l) => l.habitId !== habitId || l.status === 'completed');
  saveLocalLogs(updatedLogs);

  // Clean up local reminders linked to this habit
  try {
    const { readLocalReminders, saveLocalReminders } = await import('./reminderService');
    const localReminders = readLocalReminders();
    const filteredReminders = localReminders.filter((r) => r.linkedHabitId !== habitId);
    if (filteredReminders.length !== localReminders.length) {
      saveLocalReminders(filteredReminders);
    }
  } catch {
    // ignore
  }

  // Unlink any tasks linked to this habit
  try {
    const { readLocalTasks, saveLocalTasks } = await import('./taskService');
    const localTasks = readLocalTasks();
    let tasksChanged = false;
    const updatedTasks = localTasks.map((t) => {
      if (t.linkedHabitId === habitId) {
        tasksChanged = true;
        return { ...t, linkedHabitId: undefined };
      }
      return t;
    });
    if (tasksChanged) {
      saveLocalTasks(updatedTasks);
    }
  } catch {
    // ignore
  }

  // Unlink any goals linked to this habit
  try {
    const { readLocalGoals, saveLocalGoals } = await import('./goalService');
    const localGoals = readLocalGoals();
    let goalsChanged = false;
    const updatedGoals = localGoals.map((g) => {
      if (g.linkedHabitId === habitId || (g.linkedHabitIds && g.linkedHabitIds.includes(habitId))) {
        goalsChanged = true;
        return {
          ...g,
          linkedHabitId: g.linkedHabitId === habitId ? undefined : g.linkedHabitId,
          linkedHabitIds: g.linkedHabitIds ? g.linkedHabitIds.filter((id) => id !== habitId) : undefined,
        };
      }
      return g;
    });
    if (goalsChanged) {
      saveLocalGoals(updatedGoals);
    }
  } catch {
    // ignore
  }

  if (isCloudSyncableUser(userId) && !habitId.startsWith('temp_habit_')) {
    try {
      const targetDocId = habitId.startsWith('default-') ? `${userId}_${habitId}` : habitId;
      await deleteDoc(doc(db, 'habits', targetDocId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `habits/${habitId}`);
    }
  }

  // Also asynchronously clean up Firestore habit_logs for this habit
  if (isCloudSyncableUser(userId)) {
    try {
      const q = query(
        collection(db, 'habit_logs'),
        where('userId', '==', userId),
        where('habitId', '==', habitId)
      );
      const snap = await getDocs(q);
      snap.docs.forEach(async (d) => {
        try {
          await deleteDoc(doc(db, 'habit_logs', d.id));
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore
    }
  }

  trackHabitDeleted();
};

// Habit Logs CRUD
export const logHabit = async (logData: Omit<HabitLog, 'id' | 'createdAt' | 'updatedAt'>, skipSync: boolean = false) => {
  // Snapshot target values from the habit if not explicitly provided
  const habits = readLocalHabits();
  const habit = habits.find((h) => h.id === logData.habitId);
  const targetVal = logData.targetValue ?? habit?.targetValue ?? 1;
  const minimumVal = logData.minimumTarget ?? habit?.minimumTarget ?? targetVal;
  const targetUnit = logData.targetUnit ?? habit?.targetUnit ?? '';

  // Determine strict completion status
  const currentProgress = typeof logData.progressValue === 'number'
    ? logData.progressValue
    : (logData.status === 'completed' ? minimumVal : 0);

  const isNowCompleted = currentProgress >= minimumVal;
  let finalStatus: HabitLog['status'] = 'not_started' as any;
  if (isNowCompleted) {
    finalStatus = 'completed';
  } else if (currentProgress > 0) {
    finalStatus = 'in_progress';
  } else {
    finalStatus = (logData.status === 'missed' || logData.status === 'skipped') ? logData.status : 'not_started' as any;
  }

  // Update local logs immediately
  const localLogs = readLocalLogs();
  const existingIdx = localLogs.findIndex(
    l => l.habitId === logData.habitId && l.date === logData.date
  );

  const previous = localLogs[existingIdx];
  const previousStatus = previous?.status ?? null;

  const completedAt = isNowCompleted
    ? (logData.completedAt || (existingIdx !== -1 ? localLogs[existingIdx].completedAt : undefined) || new Date().toISOString())
    : undefined;

  const updatedLog: HabitLog = {
    ...logData,
    targetValue: targetVal,
    minimumTarget: minimumVal,
    targetUnit: targetUnit,
    status: finalStatus,
    progressValue: currentProgress,
    completedAt: completedAt,
    id: existingIdx !== -1 ? localLogs[existingIdx].id : 'log_' + Date.now(),
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx !== -1) {
    localLogs[existingIdx] = updatedLog;
  } else {
    localLogs.unshift(updatedLog);
  }
  saveLocalLogs(localLogs);
  // Patch the loaded history instead of downloading every day after each check-in.
  // Do not extend its original expiry or initialize a cache from a partial list.
  const sameDay = (l:HabitLog) => l.habitId === logData.habitId && l.date === logData.date;
  if (logsOwner === logData.userId && habitLogsMemoryCache) {
    habitLogsMemoryCache = [updatedLog, ...habitLogsMemoryCache.filter(l=>!sameDay(l))];
  }
  function confirmDay(id:string) {
    // Object identity prevents a slower write from replacing a newer edit.
    if (logsOwner === logData.userId && habitLogsMemoryCache) {
      habitLogsMemoryCache = habitLogsMemoryCache.map(l=>l===updatedLog ? {...l,id} : l);
    }
  }

  const wasCompleted = previousStatus === 'completed';

  if (!skipSync && wasCompleted !== isNowCompleted) {
    try {
      const { readLocalGoals, logDailyGoalProgress } = await import('./goalService');
      const localGoals = readLocalGoals();
      const linkedGoal = localGoals.find(g => g.linkedHabitId === logData.habitId);
      if (linkedGoal && linkedGoal.type === 'daily') {
        const goalProgressVal = typeof logData.progressValue === 'number'
          ? logData.progressValue
          : (isNowCompleted ? (linkedGoal.dailyTarget || linkedGoal.target || 1) : 0);
        await logDailyGoalProgress(linkedGoal.id, goalProgressVal, 'set', logData.userId, logData.date);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('streak_goals_updated'));
        }
      }
    } catch (e) {
      console.warn('Could not sync habit to goal:', e);
    }
  }

  if (isNowCompleted) {
    trackHabitCompleted(habit?.category);
    // Asynchronously check and reward referral first habit completion activation
    if (isCloudSyncableUser(logData.userId)) {
      import('./inviteService').then(({ checkAndRewardFirstHabitActivation }) => {
        checkAndRewardFirstHabitActivation(logData.userId);
      }).catch(err => console.warn('Could not trigger referral activation reward:', err));
    }
  } else if (existingIdx !== -1 && localLogs[existingIdx].status === 'completed') {
    trackHabitUncompleted(habit?.category);
  }

  if (isCloudSyncableUser(logData.userId)) {
    try {
      const q = query(
        collection(db, 'habit_logs'),
        where('userId', '==', logData.userId),
        where('habitId', '==', logData.habitId),
        where('date', '==', logData.date)
      );
      const snapshot = await getDocs(q);
      
      const payload: any = {
        userId: logData.userId,
        habitId: logData.habitId,
        date: logData.date,
        status: finalStatus,
        progressValue: currentProgress,
        targetValue: targetVal,
        minimumTarget: minimumVal,
        targetUnit: targetUnit,
        updatedAt: serverTimestamp(),
      };
      if (completedAt) {
        payload.completedAt = completedAt;
      }
      if (logData.note) {
        payload.note = logData.note;
      }

      if (!snapshot.empty) {
        const existingDoc = snapshot.docs[0];
        await updateDoc(doc(db, 'habit_logs', existingDoc.id), payload);
        confirmDay(existingDoc.id);
        return existingDoc.id;
      }

      const docRef = await addDoc(collection(db, 'habit_logs'), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      confirmDay(docRef.id);
      return docRef.id;
    } catch (error) {
      // Revert only this optimistic record, keeping newer edits and other habits.
      const latest = readLocalLogs();
      const index = latest.findIndex(l => l.habitId === updatedLog.habitId &&
        l.userId === updatedLog.userId && l.date === updatedLog.date &&
        l.updatedAt === updatedLog.updatedAt && l.progressValue === updatedLog.progressValue);
      if (index !== -1) {
        if (previous) latest[index] = previous;
        else latest.splice(index, 1);
        saveLocalLogs(latest);
      }
      habitLogsMemoryCache = null;
      handleFirestoreError(error, OperationType.WRITE, 'habit_logs');
    }
  }

  return updatedLog.id;
};

export const seedDefaultHabits = async (userId: string): Promise<Habit[]> => {
  if (!isCloudSyncableUser(userId)) return [];

  // 1. Guard check: has this user already seeded or initialized habits?
  const seededFlag = localStorage.getItem(`streak_habits_seeded_${userId}`);
  if (seededFlag) {
    return [];
  }

  // 2. Check Firestore: if habits exist already in Firestore, do NOT seed duplicates!
  try {
    const q = query(collection(db, 'habits'), where('userId', '==', userId));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      localStorage.setItem(`streak_habits_seeded_${userId}`, 'true');
      localStorage.setItem(`streak_habits_initialized_${userId}`, 'true');
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Habit));
    }
  } catch {
    // continue
  }

  const defaults: Omit<Habit, 'id' | 'createdAt' | 'updatedAt'>[] = [
    {
      userId,
      name: 'Workout',
      category: 'fitness',
      icon: 'dumbbell',
      color: 'lime',
      frequencyType: 'daily',
      frequencyValue: [],
      targetType: 'duration',
      targetValue: 30,
      targetUnit: 'min',
      reminderTime: '08:00',
    },
    {
      userId,
      name: 'Drink Water',
      category: 'health',
      icon: 'droplets',
      color: 'cyan',
      frequencyType: 'daily',
      frequencyValue: [],
      targetType: 'count',
      targetValue: 8,
      targetUnit: 'glasses',
      reminderTime: '10:00',
    },
    {
      userId,
      name: 'Sleep 8 Hours',
      category: 'health',
      icon: 'moon',
      color: 'violet',
      frequencyType: 'daily',
      frequencyValue: [],
      targetType: 'count',
      targetValue: 8,
      targetUnit: 'hours',
      reminderTime: '22:30',
    },
  ];

  try {
    const created: Habit[] = [];
    for (const habit of defaults) {
      const docRef = await addDoc(collection(db, 'habits'), {
        ...habit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      created.push({ id: docRef.id, ...habit });
    }
    localStorage.setItem(`streak_habits_seeded_${userId}`, 'true');
    localStorage.setItem(`streak_habits_initialized_${userId}`, 'true');
    saveLocalHabits(created);
    return created;
  } catch (error) {
    console.error('Failed to seed default habits:', error);
    return [];
  }
};

let habitLogsMemoryCache: HabitLog[] | null = null;
let logsCacheTimestamp = 0;

export const getHabitLogs = async (userId: string, startDate?: string, endDate?: string, force = false): Promise<HabitLog[]> => {
  const local = readLocalLogs();
  if (!isCloudSyncableUser(userId)) {
    let logs = local;
    if (startDate) logs = logs.filter(l => l.date >= startDate);
    if (endDate) logs = logs.filter(l => l.date <= endDate);
    return logs.sort((a, b) => b.date.localeCompare(a.date));
  }

  if (!force && logsOwner === userId && habitLogsMemoryCache && Date.now() - logsCacheTimestamp < CACHE_TTL) {
    let logs = habitLogsMemoryCache;
    if (startDate) logs = logs.filter(l => l.date >= startDate);
    if (endDate) logs = logs.filter(l => l.date <= endDate);
    return logs.sort((a, b) => b.date.localeCompare(a.date));
  }

  try {
    const key='streak.fullLogs.'+userId, day=getTodayDateKey();
    if(!force&&!startDate&&!endDate&&fresh(userId,'Habit logs',day,local))return local;
    let recent=false;
    try{recent=!force&&!startDate&&!endDate&&recentSnapshot(local,userId,day,localStorage.getItem(key),Date.now(),3600000)}catch{}
    const q = query(
      collection(db, 'habit_logs'),
      where('userId', '==', userId),
      ...(recent ? [where('date', '==', day)] : [limit(MAX_LOCAL_LOGS)])
    );

    logFirestoreRead('habitService:getHabitLogs', `habit_logs (userId: ${userId})`);
    const snapshot = await readOnce(userId,'Habit logs',recent?day:force?'refresh':'all',()=>getDocs(q));
    if (!isCloudSyncableUser(userId)) return [];
    const logs = snapshot.docs.map(d => ({ ...d.data(), id: d.id } as HabitLog));
    // Firestore IDs and local IDs differ. Count a habit-day only once, and
    // never replace the full cache with a caller's date-filtered subset.
    const remoteDays = new Set(logs.map(l => JSON.stringify([l.habitId,l.date])));
    const pending = readLocalLogs().filter(l => l.userId === userId && !remoteDays.has(JSON.stringify([l.habitId,l.date])));
    const merged = [...logs, ...pending].sort((a,b) => b.date.localeCompare(a.date));
    logsOwner = userId;
    habitLogsMemoryCache = merged;
    logsCacheTimestamp = Date.now();
    saveLocalLogs(merged);
    fullStamp(userId,'Habit logs',day,snapshot.metadata);
    if (!recent && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
      try { localStorage.setItem(key, day + '|' + Date.now()); } catch {}
    }
    return merged.filter(l => (!startDate || l.date >= startDate) && (!endDate || l.date <= endDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'habit_logs');
    return [];
  }
};

// Streak Engine
export { calculateStreakStats } from './streakEngine';

export interface JournalLog {
  id?: string;
  userId: string;
  date: string;
  text: string;
  createdAt?: any;
  updatedAt?: any;
}

// Journal CRUD
export const logReflection = async (logData: Omit<JournalLog, 'id' | 'createdAt' | 'updatedAt'>) => {
  if (!isCloudSyncableUser(logData.userId)) return '';
  try {
    let reflectionId = '';
    const q = query(
      collection(db, 'journal_logs'),
      where('userId', '==', logData.userId),
      where('date', '==', logData.date)
    );
    const snapshot = await getDocs(q);
    
    if (!snapshot.empty) {
      const existingDoc = snapshot.docs[0];
      await updateDoc(doc(db, 'journal_logs', existingDoc.id), {
        text: logData.text,
        updatedAt: serverTimestamp()
      });
      reflectionId = existingDoc.id;
    } else {
      const docRef = await addDoc(collection(db, 'journal_logs'), {
        ...logData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      reflectionId = docRef.id;
    }

    // Append / sync the reflection note to the user's daily habit logs for today
    try {
      const habitLogsQ = query(
        collection(db, 'habit_logs'),
        where('userId', '==', logData.userId),
        where('date', '==', logData.date)
      );
      const habitSnap = await getDocs(habitLogsQ);
      for (const logItem of habitSnap.docs) {
        await updateDoc(doc(db, 'habit_logs', logItem.id), {
          reflection: logData.text,
          updatedAt: serverTimestamp()
        });
      }
    } catch (syncErr) {
      console.warn('Could not append reflection to daily habit_logs:', syncErr);
    }

    return reflectionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'journal_logs');
  }
};

export const getReflection = async (userId: string, date: string): Promise<JournalLog | null> => {
  if (!isCloudSyncableUser(userId)) return null;
  try {
    const q = query(
      collection(db, 'journal_logs'),
      where('userId', '==', userId),
      where('date', '==', date)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;
    return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as JournalLog;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'journal_logs');
    return null;
  }
};

export const syncLocalToCloud = async (userId: string) => {
  if (!isCloudSyncableUser(userId)) return;
  const localHabits = readLocalHabits();
  let syncedHabits = 0;
  for (const habit of localHabits) {
    if (isGuestRecord(habit.userId)) {
      habit.userId = userId;
      let targetDocId = habit.id || 'habit_' + Date.now();
      if (targetDocId.startsWith('default-')) {
        targetDocId = `${userId}_${targetDocId}`;
      }
      const targetDocRef = doc(db, 'habits', targetDocId);
      try {
        const habitPayload: Record<string, any> = {
          userId,
          name: habit.name,
          category: habit.category || 'General',
          frequencyType: habit.frequencyType || 'daily',
          targetType: habit.targetType || 'binary',
          archived: Boolean(habit.archived),
          updatedAt: serverTimestamp(),
        };
        if (habit.description) habitPayload.description = habit.description;
        if (habit.icon) habitPayload.icon = habit.icon;
        if (habit.color) habitPayload.color = habit.color;
        if (Array.isArray(habit.frequencyValue)) habitPayload.frequencyValue = habit.frequencyValue;
        if (habit.targetValue !== undefined) habitPayload.targetValue = Number(habit.targetValue) || 1;
        if (habit.targetUnit) habitPayload.targetUnit = habit.targetUnit;
        if (habit.reminderTime) habitPayload.reminderTime = habit.reminderTime;
        if (habit.sleepBedtime) habitPayload.sleepBedtime = habit.sleepBedtime;
        if (habit.sleepWakeTime) habitPayload.sleepWakeTime = habit.sleepWakeTime;

        logFirestoreWrite('habitService:syncLocalToCloud:habit', `habits/${targetDocId}`, 'set');
        await setDoc(targetDocRef, habitPayload, { merge: true });
        syncedHabits++;
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `habits/${targetDocId}`);
      }
    }
  }
  if (syncedHabits > 0) saveLocalHabits(localHabits);
  
  const localLogs = readLocalLogs();
  let syncedLogs = 0;
  for (const log of localLogs) {
    if (isGuestRecord(log.userId)) {
      log.userId = userId;
      const targetDocId = log.id || 'log_' + Date.now();
      const targetDocRef = doc(db, 'habit_logs', targetDocId);
      try {
        const mappedHabitId = log.habitId.startsWith('default-') ? `${userId}_${log.habitId}` : log.habitId;
        const logPayload: Record<string, any> = {
          userId,
          habitId: mappedHabitId,
          date: log.date,
          status: log.status,
          updatedAt: serverTimestamp(),
        };
        if (log.progressValue !== undefined) logPayload.progressValue = Number(log.progressValue) || 0;
        if (log.note) logPayload.note = log.note;
        if (log.reflection) logPayload.reflection = log.reflection;

        logFirestoreWrite('habitService:syncLocalToCloud:log', `habit_logs/${targetDocId}`, 'set');
        await setDoc(targetDocRef, logPayload, { merge: true });
        syncedLogs++;
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `habit_logs/${targetDocId}`);
      }
    }
  }
  if (syncedLogs > 0) saveLocalLogs(localLogs);
};

export const subscribeToHabits = (
  userId: string | undefined,
  callback: (habits: Habit[]) => void
): (() => void) => {
  if (!isCloudSyncableUser(userId)) {
    callback(readLocalHabits());
    return () => {};
  }

  const q = query(
    collection(db, 'habits'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const habits = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          userId: data.userId,
          name: data.name,
          category: data.category,
          icon: data.icon,
          color: data.color,
          frequencyType: data.frequencyType,
          frequencyValue: data.frequencyValue || [],
          targetType: data.targetType,
          targetValue: data.targetValue,
          targetUnit: data.targetUnit,
          reminderTime: data.reminderTime,
          sleepBedtime: data.sleepBedtime,
          sleepWakeTime: data.sleepWakeTime,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : undefined,
        } as Habit;
      });

      if (habits.length > 0) {
        const clean = deduplicateHabits(habits);
        saveLocalHabits(clean);
        callback(clean);
      } else {
        callback(readLocalHabits());
      }
    },
    (err) => {
      console.warn('subscribeToHabits fallback to local:', err);
      callback(readLocalHabits());
    }
  );
};

export const subscribeToHabitLogs = (
  userId: string | undefined,
  callback: (logs: HabitLog[]) => void
): (() => void) => {
  if (!isCloudSyncableUser(userId)) {
    callback(readLocalLogs());
    return () => {};
  }

  const q = query(collection(db, 'habit_logs'), where('userId', '==', userId), limit(MAX_LOCAL_LOGS));
  return onSnapshot(
    q,
    (snapshot) => {
      const logs = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          userId: data.userId,
          habitId: data.habitId,
          date: data.date,
          status: data.status,
          progressValue: data.progressValue,
          note: data.note,
          reflection: data.reflection,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : undefined,
        } as HabitLog;
      });

      if (logs.length > 0) {
        saveLocalLogs(logs);
        callback(logs);
      } else {
        callback(readLocalLogs());
      }
    },
    (err) => {
      console.warn('subscribeToHabitLogs fallback to local:', err);
      callback(readLocalLogs());
    }
  );
};

export async function toggleHabitSharedStatus(habitId: string, isShared: boolean, userId?: string): Promise<void> {
  const habits = readLocalHabits();
  const habit = habits.find((h) => h.id === habitId);
  if (habit) {
    habit.isShared = isShared;
    habit.visibility = isShared ? 'shared' : 'private';
    saveLocalHabits(habits);
    if (habitsMemoryCache) {
      const idx = habitsMemoryCache.findIndex((h) => h.id === habitId);
      if (idx !== -1) {
        habitsMemoryCache[idx] = { ...habitsMemoryCache[idx], isShared, visibility: isShared ? 'shared' : 'private' };
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('streak_habits_updated'));
    }
  }

  if (userId && isCloudSyncableUser(userId)) {
    try {
      const docRef = doc(db, 'habits', habitId);
      await updateDoc(docRef, {
        isShared,
        visibility: isShared ? 'shared' : 'private',
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn('Failed cloud sync habit share status:', e);
    }
  }
}
