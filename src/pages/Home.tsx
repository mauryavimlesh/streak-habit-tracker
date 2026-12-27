import {PersonalToday} from '../components/PersonalToday';
import {personalRows,snapshot,drafts} from '../lib/OfflineStudyStore';
import {flush} from '../lib/personalSync';
import {isCloudSyncableUser} from '../lib/authUtils';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../lib/AuthContext';
import { Plus, Dumbbell, Droplets, Moon, Lightbulb, Check, Flame, Activity, Clock, CheckCircle2, Calendar as CalendarIcon, RefreshCw, Snowflake, Zap } from 'lucide-react';
import { HabitDashboard } from '../premium/HabitDashboard';
import { useSearchParams, useNavigate } from 'react-router';
import { getUserHabits, getHabitLogs, logHabit, seedDefaultHabits, Habit, HabitLog, deleteHabit, saveLocalHabits, readLocalHabits, readLocalLogs, deduplicateHabits } from '../lib/habitService';
import { TaskItem, subscribeToTasks, toggleTaskComplete, deleteTask, readLocalTasks, deduplicateTasks } from '../lib/taskService';
import { getUserActivities, Activity as FocusActivity, getLocalActivities } from '../lib/activityService';
import { getUserGoals, Goal, readLocalGoals, logDailyGoalProgressQuick, getTodayGoalProgress, calculateGoalStreak } from '../lib/goalService';
import { readLocalSleepSettings, format24To12 } from '../lib/sleepService';
import { Target, Award, Sparkles, SlidersHorizontal } from 'lucide-react';
import { DailyReflection } from '../components/ui/DailyReflection';
import { DeleteConfirmModal } from '../components/ui/DeleteConfirmModal';
import { SleepModal } from '../components/ui/SleepModal';
import { ShareModal } from '../components/ui/ShareModal';
import { StreakShareCard } from '../components/ui/StreakShareCard';
import { StreakFreezeModal } from '../components/StreakFreezeModal';
import { getStoredFreezeConfig } from '../lib/freezeService';
import { StreakFreezeConfig, FreezeStatus, getFreezeStatus } from '../lib/streakEngine';
import { cn } from '../lib/utils';
import { Edit2, Trash2, Share } from 'lucide-react';
import UserAvatar from '../components/profile/UserAvatar';
import confetti from 'canvas-confetti';
import { HabitConsistencyHeatmap } from '../components/ui/HabitConsistencyHeatmap';
import { getTodayDateKey, addDays } from '../lib/dateUtils';
import { ActiveTimerWidget } from "../components/home/ActiveTimerWidget";
import { StreakLogo } from '../components/ui/StreakLogo';
import { evaluateHabitProgress, calculateGlobalHabitStreak, StreakStatus } from '../lib/habitEngine';
import { DeferredRender } from '../components/progressive/DeferredRender';
import { calculateDailyMomentum } from '../lib/momentumService';
import { MomentumCard } from '../components/home/MomentumCard';
import { TodayPlan } from '../components/home/TodayPlan';
import { DailyReflectionModal } from '../components/ui/DailyReflectionModal';
import { readLocalJournal, getUserJournal, JournalEntry } from '../lib/journalService';
import HomeMetricsBar from '../components/home/HomeMetricsBar';
import EditProfileModal from '../components/profile/EditProfileModal';
import { getStoredLifetimeXP, syncUserXPFromCloud, calculateLevel } from '../lib/xpService';
import { triggerHaptic } from '../lib/haptics';
import { onHabitCompleted, onTaskCompleted, onGoalMilestone } from '../lib/eventDispatcher';

// Reference authentic default habits matching the design reference
const DEFAULT_HABITS: Habit[] = [
  {
    id: 'default-1',
    userId: 'default',
    name: 'Morning Workout',
    category: 'fitness',
    icon: 'dumbbell',
    color: 'lime',
    frequencyType: 'daily',
    frequencyValue: [],
    targetType: 'count',
    targetValue: 30,
    targetUnit: 'min',
    minimumTarget: 20,
    reminderTime: '08:00',
  },
  {
    id: 'default-2',
    userId: 'default',
    name: 'Drink Water',
    category: 'health',
    icon: 'droplets',
    color: 'cyan',
    frequencyType: 'daily',
    frequencyValue: [],
    targetType: 'count',
    targetValue: 8,
    targetUnit: 'glasses',
    minimumTarget: 8,
    reminderTime: '10:00',
  },
  {
    id: 'default-3',
    userId: 'default',
    name: 'Sleep 8 Hours',
    category: 'health',
    icon: 'moon',
    color: 'violet',
    frequencyType: 'daily',
    frequencyValue: [],
    targetType: 'count',
    targetValue: 8,
    targetUnit: 'hours',
    minimumTarget: 8,
    reminderTime: '22:30',
  },
];

export default function Home() {
  const { profile, user, isGuest } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const compactHome=params.get('view')!=='dashboard';
  // useTimer removed to prevent global rerenders

  // Prefer user's real or guest name
  const rawDisplayName = profile?.displayName || profile?.name || (isGuest ? 'Guest Mindful Spark' : 'User');
  const cleanedName = !isGuest ? (rawDisplayName.replace(/^Guest\s+/i, '').trim() || 'User') : rawDisplayName;
  const userName = cleanedName.startsWith('Guest ')
    ? cleanedName.replace(/^Guest\s+/i, '')
    : cleanedName.split(' ')[0];
  const userHandle = profile?.userName || '';
  const userInitial = userName.charAt(0).toUpperCase();

  const [todayStr, setTodayStr] = useState<string>(() => getTodayDateKey());
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [habits, setHabits] = useState<Habit[]>(() => {
    const local = deduplicateHabits(readLocalHabits());
    return local;
  });
  const [logs, setLogs] = useState<HabitLog[]>(() => readLocalLogs());
  const [todayTasks, setTodayTasks] = useState<TaskItem[]>(() => {
    const local = deduplicateTasks(readLocalTasks());
    const today = getTodayDateKey();
    return local.filter((t) => t.date === today);
  });
  const [allTasks, setAllTasks] = useState<TaskItem[]>(() => deduplicateTasks(readLocalTasks()));
  const [activities, setActivities] = useState<FocusActivity[]>(() => getLocalActivities());
  const [goals, setGoals] = useState<Goal[]>(() => readLocalGoals());
  const [journals, setJournals] = useState<JournalEntry[]>(() => readLocalJournal());
  const [isReflectionModalOpen, setIsReflectionModalOpen] = useState(false);
  const [offline,setOffline]=useState(!navigator.onLine);
  const [unavailable,paused]=useState(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // New state variables for Habit Notes and Sync Toast
  const [habitNotes, setHabitNotes] = useState<Record<string, string>>({});
  const [syncToastMessage, setSyncToastMessage] = useState<string | null>(null);

  // Deletion states
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  
  // Sleep tracking state
  const [editingSleepHabit, setEditingSleepHabit] = useState<Habit | null>(null);

  // Streak Freeze state
  const [isFreezeModalOpen, setIsFreezeModalOpen] = useState(false);
  const [freezeConfig, setFreezeConfig] = useState<StreakFreezeConfig>(() => getStoredFreezeConfig(user?.uid));
  const [freezeStatus, setFreezeStatus] = useState<FreezeStatus>(() => getFreezeStatus(freezeConfig, todayStr));

  useEffect(() => {
    const handleFreezeUpdate = (e: any) => {
      const updatedConfig = e.detail?.config || getStoredFreezeConfig(user?.uid);
      setFreezeConfig(updatedConfig);
      setFreezeStatus(getFreezeStatus(updatedConfig, todayStr));
    };
    window.addEventListener('streak_freeze_updated', handleFreezeUpdate);
    return () => window.removeEventListener('streak_freeze_updated', handleFreezeUpdate);
  }, [user?.uid, todayStr]);

  // Lifetime XP progression state (strictly separate from streaks)
  const [lifetimeXP, setLifetimeXP] = useState<number>(() => getStoredLifetimeXP());

  useEffect(() => {
    if (user?.uid) {
      syncUserXPFromCloud(user.uid).then(setLifetimeXP);
    }
    const handleXPUpdate = (e: any) => {
      setLifetimeXP(e.detail?.lifetimeXP ?? getStoredLifetimeXP());
    };
    window.addEventListener('streak_xp_updated', handleXPUpdate);
    return () => window.removeEventListener('streak_xp_updated', handleXPUpdate);
  }, [user?.uid]);

  // Local progress values for instant responsive Apple OS feedback on first render frame
  const [localProgress, setLocalProgress] = useState<Record<string, number>>(() => {
    const initialLogs = readLocalLogs();
    const today = getTodayDateKey();
    const progressMap: Record<string, number> = {
      'default-1': 0,
      'default-2': 0,
      'default-3': 0,
    };
    initialLogs.forEach((l) => {
      if (l.date === today) {
        progressMap[l.habitId] = l.progressValue ?? (l.status === 'completed' ? 1 : 0);
      }
    });
    return progressMap;
  });

  // Check for midnight rollover and update active day
  useEffect(() => {
    const checkDateRollover = () => {
      const currentKey = getTodayDateKey();
      setTodayStr((prev) => (prev !== currentKey ? currentKey : prev));
    };

    const interval = setInterval(checkDateRollover, 60000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDateRollover();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Real-time task synchronization
  useEffect(() => {
    const unsubscribe = subscribeToTasks(user?.uid, (tasksData) => {
      setAllTasks(tasksData);
      const filtered = tasksData.filter((t) => t.date === todayStr);
      setTodayTasks(filtered);
    }, compactHome?todayStr:'', compactHome);
    return () => unsubscribe();
  }, [user?.uid, todayStr,compactHome]);

  useEffect(() => {
    const lastSyncStr = localStorage.getItem('lastSyncTime');
    if (lastSyncStr) {
      const lastSyncTime = parseInt(lastSyncStr, 10);
      if (Date.now() - lastSyncTime > 7 * 24 * 60 * 60 * 1000) {
        setSyncToastMessage("It's been over 7 days since your last backup. Tap to sync now.");
      }
    } else {
      localStorage.setItem('lastSyncTime', Date.now().toString());
    }
  }, []);

  const fetchExtraData = async () => {
    if (user) {
      const { ensureDailyGoalTasks } = await import('../lib/goalService');
      await ensureDailyGoalTasks(user.uid);
      if(compactHome)return;
      const [a, g] = await Promise.all([
        getUserActivities(user.uid),
        getUserGoals(user.uid)
      ]);
      setActivities(a);
      setGoals(g);
    } else {
      const { ensureDailyGoalTasks } = await import('../lib/goalService');
      await ensureDailyGoalTasks();
      setGoals(readLocalGoals());
    }
  };

  const loadData = async () => {
    if (!user) {
      const localHabits = readLocalHabits();
      const firstVisit = !localHabits.length && localStorage.getItem('streak_habits_v1') === null;
      const habitsToUse = firstVisit ? DEFAULT_HABITS.map(h=>({...h,userId:'guest'})) : localHabits;
      if (firstVisit) saveLocalHabits(habitsToUse);
      setHabits(habitsToUse);
      const localLogs = readLocalLogs();
      setLogs(localLogs);

      const progressMap: Record<string, number> = {};
      const todayString = getTodayDateKey();
      localLogs.forEach((l) => {
        if (l.date === todayString) {
          const habit = habitsToUse.find((h) => h.id === l.habitId);
          const target = habit?.targetValue || 1;
          progressMap[l.habitId] = typeof l.progressValue === 'number'
            ? l.progressValue
            : (l.status === 'completed' ? target : 0);
        }
      });
      setLocalProgress(progressMap);
      setIsLoading(false);
      return;
    }
    // Only show loading placeholder if there is zero cached data AND zero default habits
    if (habits.length === 0) {
      setIsLoading(true);
    }
    try {
      const todayString = getTodayDateKey();

      const [fetchedHabits, fetchedLogs] = await Promise.all([
        getUserHabits(user.uid),
        getHabitLogs(user.uid),
      ]);
      if (todayString !== getTodayDateKey()) return;
      paused(false);
      setLogs(fetchedLogs);
      if (fetchedHabits.length > 0) {
        setHabits(fetchedHabits);
        const progressMap: Record<string, number> = {};
        const noteMap: Record<string, string> = {};
        fetchedLogs.forEach((l) => {
          if (l.date === todayString) {
            const habit = fetchedHabits.find((h) => h.id === l.habitId);
            const target = habit?.targetValue || 1;
            progressMap[l.habitId] = typeof l.progressValue === 'number'
              ? l.progressValue
              : (l.status === 'completed' ? target : 0);
            if (l.note) {
               noteMap[l.habitId] = l.note;
            }
          }
        });
        setLocalProgress(progressMap);
        setHabitNotes(noteMap);
      } else if (habits.length === 0) {
        const isInit = localStorage.getItem(`streak_habits_initialized_${user.uid}`);
        if (!isInit) {
          const seeded = await seedDefaultHabits(user.uid);
          if (seeded.length > 0) setHabits(seeded);
        }
      }
    } catch (err) {
      if(/quota|resource.exhausted|unavailable|offline|usage limit/i.test(String(err)))paused(true);
      console.error('Error syncing habits:', err);
      // Keep cached local habits intact so UI does not flash or disappear
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active=true;
    const refresh=async()=>{
      if(user&&!navigator.onLine){setOffline(true);return}
      setOffline(false);
      if(user){
        try{
          const count=await flush(user.uid);
          if(!active||!isCloudSyncableUser(user.uid))return;
          const pending=await drafts(user.uid);
          if(!active)return;
          if(pending.length)setSyncToastMessage(pending.length+' saved on device · Sync pending');
          else if(count)setSyncToastMessage('Offline check-ins synced');
        }catch{if(active)setSyncToastMessage('Device storage unavailable')}
      }
      if(!active)return;
      void fetchExtraData().catch(()=>{if(active)setSyncToastMessage('Extra stats unavailable')});
      void loadData();
    };
    const disconnect=()=>setOffline(true);
    window.addEventListener('online',refresh);
    window.addEventListener('offline',disconnect);
    void refresh();

    const onHabitsUpdated = () => setHabits(readLocalHabits());
    const onSleepUpdated = () => { setHabits(readLocalHabits()); setLogs(readLocalLogs()); };
    const onGoalsUpdated = () => { setGoals(readLocalGoals()); };

    window.addEventListener('streak_habits_updated', onHabitsUpdated);
    window.addEventListener('streak_sleep_updated', onSleepUpdated);
    window.addEventListener('streak_goals_updated', onGoalsUpdated);

    return () => {
      active=false;
      window.removeEventListener('online',refresh);
      window.removeEventListener('offline',disconnect);
      window.removeEventListener('streak_habits_updated', onHabitsUpdated);
      window.removeEventListener('streak_sleep_updated', onSleepUpdated);
      window.removeEventListener('streak_goals_updated', onGoalsUpdated);
    };
  }, [user?.uid,compactHome]);

  // Reset cached progress even when the next day has no log yet.
  const loadedDay = React.useRef(todayStr);
  useEffect(() => {
    if (loadedDay.current === todayStr) return;
    loadedDay.current = todayStr;
    setLocalProgress({});
    setHabitNotes({});
    void loadData();
  }, [todayStr]);

  // Derived stats for share card
  const totalStudyMinutes = activities.reduce((acc, a) => acc + (a.durationMinutes || 0) + Math.floor((a.durationSeconds || 0)/60), 0);
  const shareStudyHours = Math.floor(totalStudyMinutes / 60);
  const shareStudyMinutes = totalStudyMinutes % 60;
  
  const completedTasksCountShare = allTasks.filter(t => t.completed).length;
  const totalTasksCountShare = allTasks.length;
  
  const activeGoalsShare = goals.filter(g => g.status === 'in_progress').length;
  const completedGoalsShare = goals.filter(g => g.status === 'completed').length;

  // Determine step size for incrementing
  const getStep = (habit: Habit) => {
    if (habit.targetUnit === 'min') return 5;
    return 1;
  };

  // Check how many habits are completed today (strict minimum target verification)
  const isHabitCompleted = (habit: Habit) => {
    const currentVal = localProgress[habit.id!] ?? 0;
    const target = habit.targetValue || 1;
    const minimum = habit.minimumTarget ?? target;
    return currentVal >= minimum;
  };

  const displayedHabits = habits;
  
  const habitNames = new Set(displayedHabits.map(h => h.name.trim().toLowerCase()));
  const uniqueTasks = todayTasks.filter(t => !habitNames.has(t.title.trim().toLowerCase()));

  // Sort habits by relevance: incomplete/pending habits first, then completed
  const sortedHabits = [...displayedHabits].sort((a, b) => {
    const aDone = isHabitCompleted(a);
    const bDone = isHabitCompleted(b);
    if (aDone !== bDone) return aDone ? 1 : -1;
    return 0;
  });

  // Sort tasks by relevance: incomplete first, high priority first, then by time
  const sortedTasks = [...uniqueTasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.priority === 'high' && b.priority !== 'high') return -1;
    if (b.priority === 'high' && a.priority !== 'high') return 1;
    if (a.time && b.time) return a.time.localeCompare(b.time);
    return 0;
  });

  const visibleHabits = sortedHabits.slice(0, 4);
  const visibleTasks = sortedTasks.slice(0, 4);

  const completedHabitsCount = displayedHabits.filter(isHabitCompleted).length;
  const totalCount = displayedHabits.length || 3;
  const progressPercentage = totalCount === 0 ? 0 : Math.round((completedHabitsCount / totalCount) * 100);
  const leftCount = Math.max(0, totalCount - completedHabitsCount);

  // Quick action / stepper click handler
  const handleProgressUpdate = async (
    habit: Habit,
    deltaOrExact: { delta?: number; exact?: number },
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const habitId = habit.id!;
    const target = habit.targetValue || 1;
    const minimum = habit.minimumTarget ?? target;
    const current = localProgress[habitId] ?? 0;

    let nextVal = current;
    if (deltaOrExact.exact !== undefined) {
      nextVal = Math.max(0, deltaOrExact.exact);
    } else if (deltaOrExact.delta !== undefined) {
      nextVal = Math.max(0, current + deltaOrExact.delta);
    }

    // Optimistic UI state
    setLocalProgress((prev) => ({ ...prev, [habitId]: nextVal }));

    const isDone = nextVal >= minimum;
    const wasCompleted = current >= minimum;

    // Tactile haptic feedback
    if (isDone && !wasCompleted) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([40, 50, 35]);
        } catch {}
      }
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#ff902e', '#ffffff', '#ffcc8e']
      });
    } else if (nextVal > current) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(18);
        } catch {}
      }
    } else if (nextVal === 0 && wasCompleted) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(12);
        } catch {}
      }
    }

    const newStatus: 'completed' | 'in_progress' | 'not_started' = isDone
      ? 'completed'
      : (nextVal > 0 ? 'in_progress' : 'not_started');

    try {
      await logHabit({
        userId: user?.uid || 'guest',
        habitId: habitId,
        date: todayStr,
        status: newStatus as any,
        progressValue: nextVal,
        targetValue: target,
        minimumTarget: minimum,
        targetUnit: habit.targetUnit || '',
        note: habitNotes[habitId] || undefined,
      });
      setLogs((prev) => {
        const idx = prev.findIndex((l) => l.habitId === habitId && l.date === todayStr);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = {
            ...copy[idx],
            status: newStatus as any,
            progressValue: nextVal,
            targetValue: target,
            minimumTarget: minimum,
            targetUnit: habit.targetUnit || '',
            completedAt: isDone ? (copy[idx].completedAt || new Date().toISOString()) : undefined,
          };
          return copy;
        }
        return [
          ...prev,
          {
            habitId,
            date: todayStr,
            status: newStatus as any,
            progressValue: nextVal,
            targetValue: target,
            minimumTarget: minimum,
            targetUnit: habit.targetUnit || '',
            completedAt: isDone ? new Date().toISOString() : undefined,
          } as any,
        ];
      });
    } catch (err) {
      console.error('Failed to log habit:', err);
      // Rollback optimistic state to database truth
      setLocalProgress((prev) => ({ ...prev, [habitId]: current }));
      setSyncToastMessage('Check-in failed. Try again.');
      setTimeout(() => setSyncToastMessage(null),3000);
      return false;
    }
  };

  const handleIncrement = async (e: React.MouseEvent, habit: Habit) => {
    const step = getStep(habit);
    await handleProgressUpdate(habit, { delta: step }, e);
  };

  const saveNote = async (habit: Habit, note: string) => {
    const current = localProgress[habit.id!] ?? 0;
    const target = habit.targetValue || 1;
    const minimum = habit.minimumTarget ?? target;
    try {
      await logHabit({
        userId: user?.uid || 'guest',
        habitId: habit.id!,
        date: todayStr,
        status: current >= minimum ? 'completed' : (current > 0 ? 'in_progress' : 'not_started'),
        progressValue: current,
        targetValue: target,
        minimumTarget: minimum,
        targetUnit: habit.targetUnit || '',
        note: note
      });
      setHabitNotes((prev) => ({ ...prev, [habit.id!]: note }));
      setSyncToastMessage('Note saved!');
      setTimeout(() => setSyncToastMessage(null), 2200);
    } catch (err) {
      console.error('Failed to save note:', err);
    }
  };

  // Direct toggle habit completion (e.g. tapping the card or checkmark)
  const handleToggleHabitComplete = async (habit: Habit) => {
    const habitId = habit.id!;
    const target = habit.targetValue || 1;
    const minimum = habit.minimumTarget ?? target;
    const current = localProgress[habitId] ?? 0;
    const isCurrentlyDone = current >= minimum;

    // If currently done, clicking allows resetting to 0
    // If NOT done, clicking "Complete" sets progress to the full target so the configured target has actually been reached!
    const nextVal = isCurrentlyDone ? 0 : target;
    if (await handleProgressUpdate(habit, { exact: nextVal }) === false) return;

    if (nextVal >= minimum) {
      const xpResult = await onHabitCompleted({
        userId: user?.uid || 'local',
        habitId: habit.id!,
        habitName: habit.name,
        category: habit.category,
        isShared: (habit as any).isShared || (habit as any).visibility === 'shared',
      });
      if (xpResult?.newLifetimeXP !== undefined) {
        setLifetimeXP(xpResult.newLifetimeXP);
      }
    }
  };

  // Direct toggle task completion on the dashboard with tactile OS feedback
  const handleToggleTask = async (e: React.MouseEvent, taskId: string) => {
    e.stopPropagation();
    
    // Find task and determine target state for instant UI update
    const currentTask = todayTasks.find((t) => t.id === taskId);
    const willBeCompleted = currentTask ? !currentTask.completed : true;

    // Tactile 'premium OS' feedback using navigator.vibrate() when a user marks a task as done
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        if (willBeCompleted) {
          // Apple OS double-pulse confirmation vibration
          navigator.vibrate([40, 60, 40]);
        } else {
          // Subtle micro-pulse on un-checking
          navigator.vibrate(15);
        }
      } catch {
        // Ignore if blocked or unsupported
      }
    }

    // Optimistic UI state
    setTodayTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: willBeCompleted } : t))
    );

    try {
      await toggleTaskComplete(taskId, user?.uid);
      if (willBeCompleted) {
        onTaskCompleted({
          userId: user?.uid || 'local',
          taskId,
          taskTitle: currentTask?.title || 'Task',
          priority: currentTask?.priority,
        });
      }
    } catch (err) {
      console.error('Failed to toggle task:', err);
    }
  };


  const globalStreakStats = React.useMemo(() => {
    return calculateGlobalHabitStreak(displayedHabits, logs, todayStr, freezeConfig);
  }, [displayedHabits, logs, todayStr, freezeConfig]);

  const globalStreak = globalStreakStats.currentStreak;

  const momentumResult = React.useMemo(() => {
    return calculateDailyMomentum({
      dateStr: todayStr,
      habits: displayedHabits,
      logs,
      localProgress,
      tasks: allTasks,
      goals,
      activities,
      plannedFocusMinutes: 120,
    });
  }, [todayStr, displayedHabits, logs, localProgress, allTasks, goals, activities]);

  const handleIncrementGoal = async (goalId: string, delta: number) => {
    try {
      await logDailyGoalProgressQuick(goalId, todayStr, delta, user?.uid || 'local');
      const updatedGoals = readLocalGoals();
      setGoals(updatedGoals);
      if (delta > 0) {
        onGoalMilestone({
          userId: user?.uid || 'local',
          goalId,
          goalTitle: updatedGoals.find((g) => g.id === goalId)?.title || 'Goal Progress',
          isComplete: false,
        });
      }
    } catch (err) {
      console.error('Failed to increment goal:', err);
    }
  };

  const handleConfirmDeleteHabit = async () => {
    if (!deletingHabit) return;
    setIsDeleting(true);
    await deleteHabit(deletingHabit.id!, user?.uid);
    setHabits(prev => prev.filter(h => h.id !== deletingHabit.id));
    setDeletingHabit(null);
    setIsDeleting(false);
  };

  const handleConfirmDeleteTask = async () => {
    if (!deletingTask) return;
    setIsDeleting(true);
    await deleteTask(deletingTask.id!, user?.uid);
    setDeletingTask(null);
    setIsDeleting(false);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  // Icon and color mapping to replicate exact Apple OS aesthetic
  const getHabitVisuals = (habit: Habit) => {
    const nameLower = habit.name.toLowerCase();
    if (nameLower.includes('workout') || nameLower.includes('exercise') || habit.icon === 'dumbbell') {
      return {
        icon: <Dumbbell className="w-6 h-6 rotate-[-15deg]" strokeWidth={2.2} />,
        bg: 'bg-[#22361b]',
        text: 'text-accent-primary',
        ringColor: 'var(--app-accent)',
      };
    }
    if (nameLower.includes('water') || habit.icon === 'droplets') {
      return {
        icon: <Droplets className="w-6 h-6" strokeWidth={2.2} />,
        bg: 'bg-[#132935]',
        text: 'text-accent-primary',
        ringColor: 'var(--app-accent)',
      };
    }
    if (nameLower.includes('sleep') || habit.icon === 'moon') {
      return {
        icon: <Moon className="w-6 h-6" strokeWidth={2.2} />,
        bg: 'bg-[#281e39]',
        text: 'text-[#a78bfa]',
        ringColor: '#a78bfa',
      };
    }
    return {
      icon: <Activity className="w-6 h-6" strokeWidth={2.2} />,
      bg: 'bg-[#242936]',
      text: 'text-white/80',
      ringColor: 'var(--app-accent)',
    };
  };

  // Date formatted as "Saturday, September 12"
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const handleFocusClick = () => {
    navigate('/activity');
  };

  useEffect(()=>{
    const uid=user?.uid;
    if(!uid||!isCloudSyncableUser(uid)||offline||unavailable||isLoading)return;
    const rows=personalRows(uid,todayStr,habits,logs,allTasks);
    if(!rows.length)return;
    void snapshot(uid,rows).catch(()=>setSyncToastMessage('Offline copy unavailable'));
  },[user?.uid,todayStr,habits,logs,allTasks,offline,unavailable,isLoading]);
  if(user&&(offline||unavailable))return <div className="p-4">
    <PersonalToday key={user.uid} uid={user.uid}/>
    <button className="p-3 text-orange-300" onClick={()=>navigate('/focus?local=1')}>Study offline →</button>
    {!offline&&<button className="p-3 text-orange-300" onClick={()=>location.reload()}>Retry sync</button>}
  </div>;
  if (compactHome) {
    return <HabitDashboard habits={displayedHabits.filter(h => !h.archived && h.id)}
      logs={logs} today={todayStr} streak={globalStreak} progress={localProgress}
      toggle={handleToggleHabitComplete} message={syncToastMessage}
      adjust={async (habit,delta) => {
        const next = Math.max(0,(localProgress[habit.id!] || 0) + delta);
        const min = habit.minimumTarget ?? habit.targetValue ?? 1;
        if (await handleProgressUpdate(habit,{exact:next}) !== false && !isHabitCompleted(habit) && next >= min) {
          const xpResult = await onHabitCompleted({userId:user?.uid || 'local',habitId:habit.id!,habitName:habit.name,category:habit.category});
          if (xpResult?.newLifetimeXP !== undefined) {
            setLifetimeXP(xpResult.newLifetimeXP);
          }
        }
      }}/>;
  }

  return (
    <div className="p-5 max-w-md mx-auto space-y-6">
      <button onClick={() => navigate('/')}>← Habits</button>
      {/* Header */}
      <header className="flex items-center justify-between pt-3">
        <div className="flex items-center gap-3.5">
          <StreakLogo
            size={48}
            className="w-12 h-12 shrink-0 drop-shadow-md cursor-pointer active:scale-95 transition-transform"
            onClick={() => navigate('/more')}
          />
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <p className="text-[13px] font-medium text-[#7d8495] tracking-tight">
                {formattedDate}
              </p>
              {isGuest && (
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    setIsProfileModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-[10px] font-semibold text-accent-primary hover:bg-accent-primary/20 transition-colors cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-primary animate-pulse" />
                  Guest Session
                </button>
              )}
            </div>
            <h1
              onClick={() => {
                triggerHaptic('tap');
                if (isGuest) {
                  setIsProfileModalOpen(true);
                }
              }}
              className={`text-[26px] leading-[1.15] font-bold text-white tracking-tight ${
                isGuest ? 'cursor-pointer hover:text-accent-primary transition-colors' : ''
              }`}
            >
              {getGreeting()},<br />{userName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px]">
              {isGuest ? (
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    setIsProfileModalOpen(true);
                  }}
                  className="text-accent-primary font-semibold hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>Guest Account</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-accent-primary/15 border border-accent-primary/30">
                    Claim Username
                  </span>
                </button>
              ) : (
                <span
                  onClick={() => {
                    triggerHaptic('tap');
                    setIsProfileModalOpen(true);
                  }}
                  className="text-cyan-400 font-semibold font-mono cursor-pointer hover:underline"
                >
                  @{userHandle || 'username'}
                </span>
              )}
              <span className="text-[#555f75]">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                <Flame className="w-3 h-3 fill-amber-400 text-amber-400" />
                {globalStreak} Day Streak
              </span>
              <span className="text-[#555f75]">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-cyan-300">
                <Zap className="w-3 h-3 text-cyan-400" />
                {lifetimeXP.toLocaleString()} XP
              </span>
            </div>
          </div>
        </div>

        {/* Right Avatar Button with Level Badge */}
        <div 
          className="relative group cursor-pointer shrink-0"
          onClick={() => {
            triggerHaptic('tap');
            if (isGuest) {
              setIsProfileModalOpen(true);
            } else {
              navigate('/more');
            }
          }}
        >
          <UserAvatar
            avatarUrl={profile?.avatarUrl}
            name={userName}
            size="md"
            className="cursor-pointer active:scale-95 transition-transform ring-2 ring-accent-primary/30 group-hover:ring-accent-primary transition-all"
          />
          <div className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-[#181c26] border border-accent-primary/40 text-[9px] font-bold text-accent-primary shadow-sm leading-none">
            Lv.{calculateLevel(lifetimeXP).level}
          </div>
        </div>
      </header>

      {/* Prioritized 4-Metric Hierarchy Bar (STREAK, XP, LEVEL, MOMENTUM) */}
      <HomeMetricsBar
        streakDays={globalStreak}
        lifetimeXP={lifetimeXP}
        momentum={momentumResult}
        onOpenShareModal={() => setIsShareModalOpen(true)}
        habits={habits}
        logs={logs}
        isGuest={isGuest}
        onOpenAuthGate={() => setIsProfileModalOpen(true)}
      />

      {/* Real Today's Momentum Card (Deterministic Single Source of Truth) */}
      <MomentumCard
        momentum={momentumResult}
        globalStreak={globalStreak}
        freezeStatus={freezeStatus}
        onOpenFreezeModal={() => setIsFreezeModalOpen(true)}
        onOpenShareModal={() => setIsShareModalOpen(true)}
      />

      {/* Unified Today's Plan (Habits, Tasks, Daily Goals, Focus, Journal) */}
      <TodayPlan
        todayStr={todayStr}
        habits={displayedHabits}
        logs={logs}
        localProgress={localProgress}
        tasks={allTasks}
        goals={goals}
        activities={activities}
        journals={journals}
        onToggleHabit={handleToggleHabitComplete}
        onIncrementHabit={(habit, delta) => handleIncrement(habit, delta)}
        onToggleTask={(_id) => handleToggleTask({ stopPropagation: () => {} } as any, _id)}
        onIncrementGoal={handleIncrementGoal}
        onOpenJournalModal={() => setIsReflectionModalOpen(true)}
      />

      {/* AI Coach Banner */}
      <div className="glass-effect rounded-[28px] p-5 flex items-start gap-4">
        <div className="w-10 h-10 rounded-full bg-[#271f38] border border-[#3b2e55] flex items-center justify-center shrink-0">
          <Lightbulb className="w-5 h-5 text-[#a78bfa]" strokeWidth={2.2} />
        </div>
        <div>
          <p className="text-[14.5px] text-[#dbe0ea] leading-relaxed font-normal">
            Your strongest completion window is 9–12 AM. Try scheduling your hardest habit then.
          </p>
          <button
            onClick={() => navigate('/ai-coach')}
            className="text-accent-primary hover:text-[#a5ff36] font-semibold text-[13.5px] mt-2.5 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            Ask the AI Coach
          </button>
        </div>
      </div>

      {/* Focus Timer Section */}
      <ActiveTimerWidget />
      {/* Daily Goals Section (Requirement 21) */}
      {(() => {
        const dailyGoals = goals.filter((g) => g.type === 'daily' && g.status !== 'paused');
        if (dailyGoals.length === 0) return null;

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[14px] font-semibold text-[#828899] tracking-tight flex items-center gap-2">
                <Target className="w-4 h-4 text-accent-primary" /> Daily Goals
              </h3>
              <button
                onClick={() => navigate('/goals')}
                className="text-xs font-semibold text-accent-primary hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>

            <div className="space-y-2.5">
              {dailyGoals.map((goal) => {
                const todayProgress = getTodayGoalProgress(goal, todayStr);
                const dailyTarget = goal.dailyTarget || goal.target || 1;
                const isCompleted = todayProgress >= dailyTarget;
                const streak = calculateGoalStreak(goal);
                const pct = Math.min(100, Math.round((todayProgress / dailyTarget) * 100));

                return (
                  <div
                    key={goal.id}
                    className="glass-effect rounded-[24px] p-4 border border-[#232938] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-bold text-white truncate">{goal.title}</span>
                          {isCompleted ? (
                            <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-3 h-3" /> Done
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 shrink-0">
                              {Math.max(0, dailyTarget - todayProgress)} {goal.unit || 'units'} left
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#8c94a6] mt-0.5 flex items-center gap-2">
                          <span>
                            {todayProgress} / {dailyTarget} {goal.unit || 'units'} ({pct}%)
                          </span>
                          {streak.currentStreak > 0 && (
                            <span className="text-accent-primary font-bold flex items-center gap-0.5">
                              <Flame className="w-3 h-3 fill-accent-primary" /> {streak.currentStreak}d streak
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Quick log buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await logDailyGoalProgressQuick(goal.id, todayStr, 1, user?.uid);
                            fetchExtraData();
                            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                              navigator.vibrate(30);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-white border border-white/5 transition-all cursor-pointer"
                        >
                          +1
                        </button>
                        {dailyTarget >= 5 && (
                          <button
                            type="button"
                            onClick={async () => {
                              await logDailyGoalProgressQuick(goal.id, todayStr, 5, user?.uid);
                              fetchExtraData();
                              if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                                navigator.vibrate([30, 40]);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-white border border-white/5 transition-all cursor-pointer"
                          >
                            +5
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            // Toggle: if already completed, reset to 0; otherwise set to dailyTarget
                            const targetValue = isCompleted ? 0 : dailyTarget;
                            await logDailyGoalProgressQuick(goal.id, todayStr, targetValue, user?.uid, false, 'set');
                            fetchExtraData();
                            if (!isCompleted) {
                              confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } });
                            }
                          }}
                          className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                            isCompleted
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-accent-primary/20 text-accent-primary hover:bg-accent-primary/30 border border-accent-primary/30'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="w-full bg-[#1b1f2b] h-2 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-accent-primary transition-all duration-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Habits List Section */}
      <div>
        <div className="flex items-center justify-between px-1 mb-3">
          <h3 className="text-[14px] font-semibold text-[#828899] tracking-tight">
            Up next · {leftCount} left
          </h3>
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/habits/new')}
              className="text-accent-primary hover:text-[#a5ff36] text-[14px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4 stroke-[3]" /> Add
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center text-sm text-[#7d8495] py-12">Loading habits...</div>
        ) : visibleHabits.length === 0 ? (
          <div className="text-center py-8 px-4 rounded-[24px] bg-[#161922] border border-[#212633]">
            <p className="text-[14px] text-[#7d8495] mb-3">No active habits yet.</p>
            <button
              onClick={() => navigate('/habits/new')}
              className="text-xs font-semibold px-4 py-2 rounded-full bg-accent-primary text-black inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" /> Add your first habit
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleHabits.map((habit) => {
              const visuals = getHabitVisuals(habit);
              const currentVal = localProgress[habit.id!] ?? 0;
              const target = habit.targetValue || 1;
              const minimum = habit.minimumTarget ?? target;
              const progressInfo = evaluateHabitProgress(habit, currentVal);
              const isCompleted = progressInfo.isCompleted;
              const isSleep = habit.name.toLowerCase().includes('sleep');

              const renderStreakBadge = (status: StreakStatus) => {
                switch (status) {
                  case 'completed':
                    return (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent-primary bg-accent-primary/10 border border-accent-primary/25 px-2.5 py-0.5 rounded-full">
                        ✓ Completed
                      </span>
                    );
                  case 'in_progress':
                    return (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 bg-sky-400/10 border border-sky-400/25 px-2.5 py-0.5 rounded-full">
                        ◐ In progress
                      </span>
                    );
                  case 'missed':
                    return (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400 bg-rose-400/10 border border-rose-400/25 px-2.5 py-0.5 rounded-full">
                        ✕ Missed
                      </span>
                    );
                  case 'not_started':
                  default:
                    return (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#828899] bg-white/5 border border-white/10 px-2.5 py-0.5 rounded-full">
                        ○ Not started
                      </span>
                    );
                }
              };

              return (
                <div key={habit.id} className="rounded-[22px] glass-effect p-4 flex flex-col gap-3 transition-all border border-white/5 hover:border-white/10">
                  {/* Header row: Icon, Title & target, Status Badge, Edit/Delete */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-[44px] h-[44px] rounded-full ${visuals.bg} ${visuals.text} flex items-center justify-center shrink-0`}>
                        {visuals.icon}
                      </div>
                      <div className="flex flex-col truncate">
                        <span className={cn(
                          'text-[15.5px] font-semibold tracking-tight truncate',
                          isCompleted ? 'text-white/80' : 'text-white'
                        )}>
                          {habit.name}
                        </span>
                        <span className="text-[12.5px] font-medium text-[#7d8495] mt-0.5">
                          {target} {habit.targetUnit || 'times'} target
                          {minimum < target && ` • Min ${minimum} for streak`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {renderStreakBadge(progressInfo.status)}
                      <div className="flex items-center gap-0.5">
                        <button 
                          onClick={(e) => { e.stopPropagation(); navigate(`/habits/new?edit=${habit.id}`); }}
                          className="p-1.5 rounded-full hover:bg-white/10 text-[#7d8495] hover:text-white transition-colors"
                          title="Edit Habit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setDeletingHabit(habit); }}
                          className="p-1.5 rounded-full hover:bg-red-500/10 text-[#7d8495] hover:text-red-400 transition-colors"
                          title="Delete Habit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar & Details */}
                  {isSleep ? (
                    <div className="pt-1 flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs text-[#828899]">
                        <span>Bedtime: {habit.sleepBedtime ? format24To12(habit.sleepBedtime) : '11:00 PM'} → {habit.sleepWakeTime ? format24To12(habit.sleepWakeTime) : '07:00 AM'}</span>
                        <span className="font-semibold text-white">{currentVal}h / {target}h</span>
                      </div>
                      <button
                        onClick={() => setEditingSleepHabit(habit)}
                        className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-2"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> Log / Edit Sleep
                      </button>
                    </div>
                  ) : (
                    <div className="pt-1 flex flex-col gap-2">
                      {/* Progress Breakdown */}
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex flex-col">
                          <span className="text-[#7d8495] text-[11px] uppercase tracking-wider font-semibold">Today's Progress</span>
                          <span className="text-[14px] font-bold text-white mt-0.5">
                            {currentVal} <span className="text-[#7d8495] font-normal text-xs">/ {target} {habit.targetUnit || 'times'}</span>
                          </span>
                        </div>
                        <div className="flex flex-col items-end">
                          <span className="text-[#7d8495] text-[11px] uppercase tracking-wider font-semibold">Remaining</span>
                          <span className={cn('text-[14px] font-bold mt-0.5', isCompleted ? 'text-accent-primary' : 'text-[#828899]')}>
                            {isCompleted ? '0 (Target reached)' : `${Math.max(0, target - currentVal)} ${habit.targetUnit || 'times'}`}
                          </span>
                        </div>
                      </div>

                      {/* Progress Track */}
                      <div className="w-full bg-[#1b1f2b] h-2 rounded-full overflow-hidden relative">
                        <div
                          className={cn(
                            'h-full transition-all duration-300 rounded-full',
                            isCompleted ? 'bg-accent-primary' : (currentVal > 0 ? 'bg-sky-400' : 'bg-transparent')
                          )}
                          style={{ width: `${Math.min(100, Math.round((currentVal / target) * 100))}%` }}
                        />
                      </div>

                      {/* Streak Requirement Status Text */}
                      <div className="text-[12px] pt-0.5">
                        {isCompleted ? (
                          <div className="text-accent-primary font-medium flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            ✓ {habit.name} completed · Today's streak requirement completed.
                          </div>
                        ) : currentVal > 0 ? (
                          <div className="text-[#9ca3af] flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-sky-400" />
                            Needs {Math.max(0, minimum - currentVal)} {habit.targetUnit || 'times'} more to count toward streak.
                          </div>
                        ) : (
                          <div className="text-[#7d8495] flex items-center gap-1.5">
                            <Target className="w-3.5 h-3.5 text-[#828899]" />
                            Complete at least {minimum} {habit.targetUnit || 'times'} to count toward streak.
                          </div>
                        )}
                      </div>

                      {/* Quick Action Buttons */}
                      <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                        {habit.targetUnit === 'min' ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleProgressUpdate(habit, { delta: 5 }); }}
                              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-white border border-white/10 transition-all cursor-pointer"
                            >
                              +5 min
                            </button>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleProgressUpdate(habit, { delta: 10 }); }}
                              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-white border border-white/10 transition-all cursor-pointer"
                            >
                              +10 min
                            </button>
                            {target >= 20 && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleProgressUpdate(habit, { delta: 15 }); }}
                                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-white border border-white/10 transition-all cursor-pointer"
                              >
                                +15 min
                              </button>
                            )}
                            {currentVal > 0 && (
                              <button
                                type="button"
                                title="Step back 5 min"
                                onClick={(e) => { e.stopPropagation(); handleProgressUpdate(habit, { delta: -5 }); }}
                                className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-[#828899] hover:text-white border border-white/10 transition-all cursor-pointer"
                              >
                                -5
                              </button>
                            )}
                          </>
                        ) : habit.targetType === 'binary' ? (
                          <span className="text-xs text-[#7d8495]">Single daily check-in</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleProgressUpdate(habit, { delta: 1 }); }}
                              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-white border border-white/10 transition-all cursor-pointer"
                            >
                              +1 {habit.targetUnit || ''}
                            </button>
                            {target >= 5 && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleProgressUpdate(habit, { delta: 5 }); }}
                                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-white border border-white/10 transition-all cursor-pointer"
                              >
                                +5 {habit.targetUnit || ''}
                              </button>
                            )}
                            {currentVal > 0 && (
                              <button
                                type="button"
                                title="Step back 1"
                                onClick={(e) => { e.stopPropagation(); handleProgressUpdate(habit, { delta: -1 }); }}
                                className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-bold text-[#828899] hover:text-white border border-white/10 transition-all cursor-pointer"
                              >
                                -1
                              </button>
                            )}
                          </>
                        )}

                        {/* Complete Action Button */}
                        <div className="ml-auto">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleToggleHabitComplete(habit); }}
                            className={cn(
                              'px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95',
                              isCompleted
                                ? 'bg-[#22361b] text-accent-primary border border-[#2d5025] hover:bg-[#2d4724]'
                                : 'bg-accent-primary text-black hover:bg-[#a5ff36]'
                            )}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            {isCompleted ? 'Completed' : 'Complete'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Optional Note */}
                  {isCompleted && (
                    <div className="pt-2 border-t border-white/5 animate-in fade-in slide-in-from-top-2 duration-300">
                      <input
                        type="text"
                        placeholder="Add a quick reflection or note..."
                        value={habitNotes[habit.id!] || ''}
                        onChange={(e) => setHabitNotes(prev => ({ ...prev, [habit.id!]: e.target.value }))}
                        onBlur={() => saveNote(habit, habitNotes[habit.id!] || '')}
                        className="w-full bg-transparent border-b border-[#262b36] text-[13px] text-white focus:outline-none focus:border-accent-primary pb-1 placeholder:text-[#7d8495] transition-colors"
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {displayedHabits.length > 4 && (
              <div className="flex items-center justify-center pt-1 px-1">
                <button
                  type="button"
                  onClick={() => navigate('/habits')}
                  className="text-[13px] font-semibold text-accent-primary hover:text-[#a5ff36] transition-colors cursor-pointer py-1"
                >
                  View All Habits ({displayedHabits.length})
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Habit Consistency Heatmap Component (Progressively Loaded to minimize initial layout blocking) */}
      <DeferredRender
        delay={50}
        fallback={
          <div className="rounded-[22px] glass-effect p-4 h-32 flex items-center justify-center border border-white/5 opacity-30 animate-pulse">
            <span className="text-xs text-[#7d8495] font-medium">Loading consistency trends...</span>
          </div>
        }
      >
        <HabitConsistencyHeatmap
          habits={displayedHabits}
          logs={logs}
          localProgress={localProgress}
        />
      </DeferredRender>

      {/* Today's Tasks Section with tactile vibration feedback */}
      {todayTasks.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[14px] font-semibold text-[#828899] tracking-tight">
              Today's Tasks · {todayTasks.filter((t) => !t.completed).length} left
            </h3>
            <button
              onClick={() => navigate('/calendar')}
              className="text-accent-primary hover:text-[#a5ff36] text-[13px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <CalendarIcon className="w-3.5 h-3.5" /> View Calendar
            </button>
          </div>

          <div className="space-y-2.5">
            {visibleTasks.map((task) => (
              <div key={task.id} className="flex flex-col gap-2">
              <div
                onClick={(e) => handleToggleTask(e, task.id)}
                className="glass-effect-interactive rounded-[22px] px-4 py-3.5 flex items-center justify-between group cursor-pointer transition-all active:scale-[0.985]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={cn(
                      'w-6 h-6 rounded-full border flex items-center justify-center transition-all shrink-0',
                      task.completed
                        ? 'bg-[#22361b] border-[#2d5025] text-accent-primary'
                        : 'border-[#374151] group-hover:border-accent-primary/60 bg-[#161922]'
                    )}
                  >
                    {task.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                  <div className="flex flex-col truncate">
                    <span
                      className={cn(
                        'text-[14.5px] font-semibold tracking-tight truncate transition-all',
                        task.completed ? 'text-white/50 line-through' : 'text-white'
                      )}
                    >
                      {task.title}
                    </span>
                    <div className="flex items-center gap-2 mt-0.5 text-[12px] font-medium text-[#7d8495]">
                      {task.time && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#7d8495]" />
                          {task.time} {task.category ? `· ${task.category}` : ''}
                        </span>
                      )}
                      {typeof task.targetQuantity === 'number' && task.targetQuantity > 0 && (
                        <span className="text-accent-primary font-bold">
                          {task.progressQuantity ?? 0}/{task.targetQuantity} {task.unit || 'units'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      'text-[11px] font-medium px-2.5 py-1 rounded-full shrink-0',
                      task.completed
                        ? 'bg-white/5 text-white/40'
                        : task.priority === 'high'
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        : 'bg-[#1a1d25] text-[#9ca2b2] border border-[#262b36]'
                    )}
                  >
                    {task.completed ? 'Done' : task.type || 'Task'}
                  </span>
                  
                  {/* Internal Edit/Delete Actions */}
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button 
                      onClick={(e) => { e.stopPropagation(); navigate('/calendar'); }}
                      className="p-1.5 rounded-full hover:bg-white/10 text-[#7d8495] hover:text-white transition-colors"
                      title="Edit Task"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setDeletingTask(task); }}
                      className="p-1.5 rounded-full hover:bg-red-500/10 text-[#7d8495] hover:text-red-400 transition-colors"
                      title="Delete Task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              </div>
            ))}

            {todayTasks.length > 4 && (
              <div className="flex items-center justify-center pt-1 px-1">
                <button
                  type="button"
                  onClick={() => navigate('/calendar')}
                  className="text-[13px] font-semibold text-accent-primary hover:text-[#a5ff36] transition-colors cursor-pointer py-1"
                >
                  View All Tasks ({todayTasks.length})
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Daily Reflection (Progressively Loaded) */}
      {user && (
        <DeferredRender delay={75}>
          <div className="pt-2">
            <DailyReflection userId={user.uid} date={todayStr} />
          </div>
        </DeferredRender>
      )}

      {syncToastMessage && (
        <div 
          className="fixed bottom-[100px] left-1/2 transform -translate-x-1/2 z-50 animate-in slide-in-from-bottom-5 fade-in duration-300 cursor-pointer"
          onClick={() => {
            setSyncToastMessage(null);
            navigate('/sync');
          }}
        >
          <div className="bg-accent-primary text-[#1a1d25] px-5 py-3 rounded-full shadow-lg font-semibold text-sm flex items-center gap-2 whitespace-nowrap">
            <RefreshCw className="w-4 h-4" />
            {syncToastMessage}
          </div>
        </div>
      )}

      {deletingHabit && (
        <DeleteConfirmModal
          isOpen={true}
          onClose={() => setDeletingHabit(null)}
          onConfirm={handleConfirmDeleteHabit}
          title={deletingHabit.name || 'Habit'}
          itemType="habit"
          isDeleting={isDeleting}
        />
      )}
      
      {deletingTask && (
        <DeleteConfirmModal
          isOpen={true}
          onClose={() => setDeletingTask(null)}
          onConfirm={handleConfirmDeleteTask}
          title={deletingTask.title || 'Task'}
          itemType="task"
          isDeleting={isDeleting}
        />
      )}

      {isShareModalOpen && (
        <ShareModal
          isOpen={true}
          onClose={() => setIsShareModalOpen(false)}
          fileName={`streak-${globalStreak}-days`}
        >
          {(format) => (
            <StreakShareCard
              streak={globalStreak}
              userName={userName}
              totalHabits={totalCount}
              completedHabits={completedHabitsCount}
              format={format}
              studyHours={shareStudyHours}
              studyMinutes={shareStudyMinutes}
              completedTasks={completedTasksCountShare}
              totalTasks={totalTasksCountShare}
              activeGoals={activeGoalsShare}
              completedGoals={completedGoalsShare}
            />
          )}
        </ShareModal>
      )}

      {isFreezeModalOpen && (
        <StreakFreezeModal
          isOpen={true}
          onClose={() => setIsFreezeModalOpen(false)}
          userId={user?.uid}
          onFreezeChange={(updated) => {
            setFreezeConfig(updated);
            setFreezeStatus(getFreezeStatus(updated, todayStr));
          }}
        />
      )}

      {editingSleepHabit && (
        <SleepModal
          isOpen={true}
          onClose={() => setEditingSleepHabit(null)}
          habit={editingSleepHabit}
          onSaved={() => {
            loadData();
            fetchExtraData();
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
              navigator.vibrate([40, 60, 40]);
            }
          }}
        />
      )}

      {isReflectionModalOpen && (
        <DailyReflectionModal
          isOpen={true}
          onClose={() => setIsReflectionModalOpen(false)}
          momentum={momentumResult}
          userId={user?.uid}
          onSaved={() => {
            setJournals(readLocalJournal());
          }}
        />
      )}

      {/* Edit Profile / Guest Session Gate Modal */}
      <EditProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />
    </div>
  );
}
