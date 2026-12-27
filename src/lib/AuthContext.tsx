import { observeProfile } from './profileRecovery';
import firebaseConfig from '../../firebase-applet-config.json';
import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { User, onAuthStateChanged, signOut as fbSignOut } from 'firebase/auth';
import { auth, db } from './firebase';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { clearAllLocalData } from './settingsService';
import { saveAppearanceSettings, readAppearanceSettings } from './themeService';
import { syncLocalToCloud } from './habitService';
import { syncLocalTasksToCloud } from './taskService';
import { syncLocalJournalToCloud } from './journalService';
import { syncLocalGoalsToCloud } from './goalService';
import { syncLocalRemindersToCloud } from './reminderService';
import { trackLogin, trackLogout, identifyUser } from './analyticsService';
import { logFirestoreWrite } from './firestoreLogger';
import { setXPCache } from './xpService';
import {
  migrateGuestDataToFirestore,
  hasGuestDataToMigrate,
  MigrationResult,
} from './guestMigrationService';

export type AuthState = 'loading' | 'guest' | 'authenticated' | 'error';

export interface UserProfile {
  isGuest?: boolean;
  name?: string;
  userName?: string;
  userNameNormalized?: string;
  displayName?: string;
  email?: string;
  avatarUrl?: string;
  mainGoal?: string;
  selectedGoals?: string[];
  hasCompletedOnboarding?: boolean;
  onboardingCompleted?: boolean;
  routinePreference?: string;
  appearancePreference?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface UserSession {
  authState: AuthState;
  isAuthenticated: boolean;
  isGuest: boolean;
  userId: string | null;
  email: string | null;
  displayName: string;
  username: string;
  avatarUrl: string;
  accountType: 'guest' | 'authenticated';
  createdAt: string;
  updatedAt: string;
  onboardingCompleted: boolean;
  selectedGoals: string[];
  mainGoal?: string;
  routinePreference?: string;
  appearancePreference?: string;
}

export const STREAK_GUEST_DATA_KEY = 'streak_guest_data';
export const LOCAL_STORAGE_PROFILE_KEY = 'streak_user_profile';
export const LOCAL_STORAGE_ONBOARDING_KEY = 'streak_onboarding_completed';
export const STREAK_PROFILE_UPDATED_EVENT = 'streak_profile_updated';

export interface GuestData {
  id: string;
  isGuest: true;
  displayName: string;
  name: string;
  userName: string;
  avatarUrl?: string;
  selectedGoals?: string[];
  mainGoal?: string;
  routinePreference?: string;
  appearancePreference?: string;
  onboardingCompleted?: boolean;
  hasCompletedOnboarding?: boolean;
  createdAt: string;
  updatedAt: string;
  dataVersion?: number;
  habits?: any[];
  habitLogs?: any[];
  tasks?: any[];
  goals?: any[];
  journal?: any[];
  reminders?: any[];
  settings?: Record<string, any>;
}

export interface AuthContextType {
  session: UserSession;
  userSession: UserSession;
  user: User | null;
  profile: UserProfile | null;
  userProfile: UserProfile | null;
  guestData: GuestData | null;
  isGuest: boolean;
  isAuthenticated: boolean;
  authState: AuthState;
  profileError: string | null;
  retryProfile: () => void;
  onboardingCompleted: boolean;
  loading: boolean;
  logout: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
  removeProfilePhoto: () => Promise<void>;
  saveUserProfileToFirestore: (data: Partial<UserProfile>, targetUid?: string) => Promise<void>;
  setOnboardingCompleted: (completed: boolean) => Promise<void>;
  resetOnboarding: () => void;
  continueAsGuest: (customName?: string) => GuestData;
  resetGuestSession: () => GuestData;
  migrateGuestData: () => Promise<MigrationResult | null>;
}

const GUEST_ADJECTIVES = [
  'Mindful', 'Focused', 'Quiet', 'Curious', 'Daily', 
  'Swift', 'Steady', 'Calm', 'Brave', 'Rising', 'Serene', 'Atomic'
];

const GUEST_NOUNS = [
  'Spark', 'Nova', 'Runner', 'Mind', 'Flame', 'Voyager', 
  'Builder', 'Striver', 'Falcon', 'Phoenix', 'Seeker'
];

export const generateRandomGuestName = (): string => {
  const adj = GUEST_ADJECTIVES[Math.floor(Math.random() * GUEST_ADJECTIVES.length)];
  const noun = GUEST_NOUNS[Math.floor(Math.random() * GUEST_NOUNS.length)];
  return `Guest ${adj} ${noun}`;
};

export const getStoredGuestData = (): GuestData | null => {
  try {
    const raw = localStorage.getItem(STREAK_GUEST_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          ...parsed,
          userName: '',
          isGuest: true,
        };
      }
    }
  } catch (e) {
    console.error('Failed reading streak_guest_data:', e);
  }
  return null;
};

export const createDefaultGuestData = (customName?: string): GuestData => {
  const displayName = customName || generateRandomGuestName();
  const now = new Date().toISOString();
  return {
    id: `guest_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    isGuest: true,
    displayName,
    name: displayName,
    userName: '', // Guests do not have permanent usernames
    avatarUrl: '',
    selectedGoals: ['fitness', 'discipline'],
    onboardingCompleted: true,
    hasCompletedOnboarding: true,
    createdAt: now,
    updatedAt: now,
    dataVersion: 1,
  };
};

export const saveGuestData = (data: Partial<GuestData>): GuestData => {
  try {
    const current = getStoredGuestData() || createDefaultGuestData();
    const resolvedName = data.displayName || data.userName || data.name || current.displayName;
    const isCompleted = data.onboardingCompleted ?? data.hasCompletedOnboarding ?? current.onboardingCompleted ?? current.hasCompletedOnboarding ?? true;
    const updated: GuestData = {
      ...current,
      ...data,
      isGuest: true,
      displayName: resolvedName,
      name: resolvedName,
      userName: '',
      onboardingCompleted: Boolean(isCompleted),
      hasCompletedOnboarding: Boolean(isCompleted),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STREAK_GUEST_DATA_KEY, JSON.stringify(updated));
    localStorage.setItem(LOCAL_STORAGE_PROFILE_KEY, JSON.stringify(updated));
    if (updated.onboardingCompleted) {
      localStorage.setItem(LOCAL_STORAGE_ONBOARDING_KEY, 'true');
    }
    window.dispatchEvent(new CustomEvent(STREAK_PROFILE_UPDATED_EVENT, { detail: updated }));
    return updated;
  } catch (e) {
    console.error('Failed writing streak_guest_data:', e);
    return createDefaultGuestData();
  }
};

export const getOrInitGuestData = (): GuestData => {
  const existing = getStoredGuestData();
  if (existing) return existing;

  try {
    const legacyRaw = localStorage.getItem(LOCAL_STORAGE_PROFILE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (!parsed.isGuest) return saveGuestData(createDefaultGuestData());
      const name = parsed.displayName || parsed.name || parsed.userName || generateRandomGuestName();
      const guest: GuestData = {
        id: `guest_${Date.now()}`,
        isGuest: true,
        displayName: name.startsWith('Guest') ? name : `Guest ${name}`,
        name: name.startsWith('Guest') ? name : `Guest ${name}`,
        userName: '',
        avatarUrl: parsed.avatarUrl || '',
        selectedGoals: parsed.selectedGoals || ['fitness', 'discipline'],
        onboardingCompleted: true,
        hasCompletedOnboarding: true,
        createdAt: parsed.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveGuestData(guest);
      return guest;
    }
  } catch {}

  const newGuest = createDefaultGuestData();
  saveGuestData(newGuest);
  return newGuest;
};

export const getStoredLocalProfile = (): UserProfile | null => {
  const guest = getStoredGuestData();
  if (guest) return guest;

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PROFILE_KEY);
    const rawCompleted = localStorage.getItem(LOCAL_STORAGE_ONBOARDING_KEY) === 'true';
    if (raw) {
      const parsed = JSON.parse(raw);
      const isDone = Boolean(parsed.onboardingCompleted ?? parsed.hasCompletedOnboarding ?? rawCompleted);
      return {
        ...parsed,
        hasCompletedOnboarding: isDone,
        onboardingCompleted: isDone,
      };
    }
    if (rawCompleted) {
      return getOrInitGuestData();
    }
  } catch (e) {
    console.error('Failed reading local profile:', e);
  }
  return getOrInitGuestData();
};

const defaultSession: UserSession = {
  authState: 'loading',
  isAuthenticated: false,
  isGuest: true,
  userId: null,
  email: null,
  displayName: 'Guest',
  username: '',
  avatarUrl: '',
  accountType: 'guest',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  onboardingCompleted: false,
  selectedGoals: ['fitness', 'discipline'],
};

const AuthContext = createContext<AuthContextType>({
  session: defaultSession,
  userSession: defaultSession,
  user: null,
  profile: null,
  userProfile: null,
  guestData: null,
  isGuest: true,
  isAuthenticated: false,
  authState: 'loading',
  onboardingCompleted: false,
  loading: true,
  profileError: null,
  retryProfile: () => {},
  logout: async () => {},
  signOut: async () => {},
  updateProfile: async () => {},
  removeProfilePhoto: async () => {},
  saveUserProfileToFirestore: async () => {},
  setOnboardingCompleted: async () => {},
  resetOnboarding: () => {},
  continueAsGuest: () => createDefaultGuestData(),
  resetGuestSession: () => createDefaultGuestData(),
  migrateGuestData: async () => null,
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const reconnect = React.useRef<() => void>(() => {});
  const retryProfile = useCallback(() => reconnect.current(), []);
  const [authError, setAuthError] = useState<string | null>(null);

  const isAuthenticated = Boolean(user && !user.isAnonymous);
  const isGuest = !isAuthenticated;

  // Build centralized canonical UserSession model
  const session = useMemo<UserSession>(() => {
    if (loading) {
      return {
        ...defaultSession,
        authState: 'loading',
      };
    }

    if (authError) {
      return {
        ...defaultSession,
        authState: 'error',
      };
    }

    if (isAuthenticated && user) {
      const rawName = profile?.displayName || profile?.name || user.displayName || 'Explorer';
      const resolvedDisplayName = rawName.replace(/^Guest\s+/i, '').trim() || 'Explorer';
      const resolvedUsername = profile?.userName || '';
      const isCompleted = Boolean(profile?.onboardingCompleted ?? profile?.hasCompletedOnboarding ?? false);

      return {
        authState: 'authenticated',
        isAuthenticated: true,
        isGuest: false,
        userId: user.uid,
        email: user.email || profile?.email || null,
        displayName: resolvedDisplayName,
        username: resolvedUsername,
        avatarUrl: profile?.avatarUrl || user.photoURL || '',
        accountType: 'authenticated',
        createdAt: profile?.createdAt || new Date().toISOString(),
        updatedAt: profile?.updatedAt || new Date().toISOString(),
        onboardingCompleted: isCompleted,
        selectedGoals: profile?.selectedGoals || ['fitness', 'discipline'],
        mainGoal: profile?.mainGoal,
        routinePreference: profile?.routinePreference,
        appearancePreference: profile?.appearancePreference,
      };
    }

    // Guest Mode
    const rawGuestName = profile?.displayName || profile?.name || 'Guest Mindful Spark';
    const isCompleted = Boolean(profile?.onboardingCompleted ?? profile?.hasCompletedOnboarding ?? false);

    return {
      authState: 'guest',
      isAuthenticated: false,
      isGuest: true,
      userId: null,
      email: null,
      displayName: rawGuestName,
      username: '',
      avatarUrl: profile?.avatarUrl || '',
      accountType: 'guest',
      createdAt: profile?.createdAt || new Date().toISOString(),
      updatedAt: profile?.updatedAt || new Date().toISOString(),
      onboardingCompleted: isCompleted,
      selectedGoals: profile?.selectedGoals || ['fitness', 'discipline'],
      mainGoal: profile?.mainGoal,
      routinePreference: profile?.routinePreference,
      appearancePreference: profile?.appearancePreference,
    };
  }, [loading, authError, isAuthenticated, user, profile]);

  // Helper to persist profile fields safely to Firestore matching firestore.rules
  const saveUserProfileToFirestore = useCallback(async (data: Partial<UserProfile>, targetUid?: string) => {
    const uid = targetUid || user?.uid || auth.currentUser?.uid;
    if (!uid || uid !== auth.currentUser?.uid || auth.currentUser.isAnonymous) throw new Error('Sign in again to save changes.');

    try {
      const userRef = doc(db, 'users', uid);
      const fsData: Record<string, any> = {
        updatedAt: serverTimestamp(),
      };
      if (data.name !== undefined) {
        fsData.name = data.name;
        fsData.displayName = data.name;
      } else if (data.displayName !== undefined) {
        fsData.name = data.displayName;
        fsData.displayName = data.displayName;
      }

      if (data.userName !== undefined) {
        fsData.userName = data.userName;
        fsData.userNameNormalized = data.userName.trim().toLowerCase();
      }
      
      if (data.email !== undefined) fsData.email = data.email;
      else if (auth.currentUser?.email) fsData.email = auth.currentUser.email;

      
      if (data.avatarUrl !== undefined) fsData.avatarUrl = data.avatarUrl || '';
      if (data.mainGoal !== undefined) fsData.mainGoal = data.mainGoal;
      if (data.selectedGoals !== undefined && Array.isArray(data.selectedGoals)) {
        fsData.selectedGoals = data.selectedGoals;
      }
      if (data.routinePreference !== undefined) fsData.routinePreference = data.routinePreference;
      if (data.appearancePreference !== undefined) fsData.appearancePreference = data.appearancePreference;
      
      const isCompleted = data.onboardingCompleted ?? data.hasCompletedOnboarding;
      if (isCompleted !== undefined) {
        fsData.onboardingCompleted = Boolean(isCompleted);
        fsData.hasCompletedOnboarding = Boolean(isCompleted);
      }

      logFirestoreWrite('AuthContext:saveUserProfile', `users/${uid}`, 'set');
      await setDoc(userRef, fsData, { merge: true });

    } catch (err) {
      console.error('Failed to sync profile to Firestore:', err);
      throw err;
    }
  }, []);

  useEffect(() => {
    let stopProfile = () => {};
    const unsubscribe = onAuthStateChanged(auth, (account) => {
      stopProfile();
      reconnect.current = () => {};
      stopProfile = () => {};
      identifyUser(account?.uid || null);
      setAuthError(null);
      if (!account || account.isAnonymous) {
        setUser(null);
        setProfile(getOrInitGuestData());
        setLoading(false);
        return;
      }

      const uid = account.uid;
      setLoading(true);
      setUser(account);
      setProfile(null);
      trackLogin('auth_state');
      if (hasGuestDataToMigrate()) {
        void migrateGuestDataToFirestore(uid, account.email || undefined).catch(console.warn);
      } else {
        void Promise.allSettled([
          syncLocalToCloud(uid), syncLocalTasksToCloud(uid), syncLocalJournalToCloud(uid),
          syncLocalGoalsToCloud(uid), syncLocalRemindersToCloud(uid),
        ]);
      }

      // Subscribe to this account only. A guest flag or another tab's local
      // profile must never complete onboarding for a newly signed-in user.
      const receive = (data: Record<string, any>) => {
        setAuthError(null);
        const handle = data.userNameNormalized || '';
        const complete = Boolean(handle && (data.onboardingCompleted || data.hasCompletedOnboarding));
        const name = data.name || data.displayName || account.displayName || '';
        const next: UserProfile = {
          ...data, isGuest: false, name, displayName: name, userName: handle,
          email: account.email || '', avatarUrl: data.avatarUrl ?? account.photoURL ?? '',
          onboardingCompleted: complete, hasCompletedOnboarding: complete,
        };
        setProfile(next);
        setLoading(false);
        if (typeof data.lifetimeXP === 'number') setXPCache(uid, data.lifetimeXP);
        try {
          localStorage.setItem(LOCAL_STORAGE_PROFILE_KEY, JSON.stringify(next));
          localStorage.setItem(LOCAL_STORAGE_ONBOARDING_KEY, String(complete));
          if (data.appearancePreference) {
            saveAppearanceSettings(readAppearanceSettings(data.appearancePreference));
          }
        } catch { /* Profile is still available in memory. */ }
      };
      const subscribe = () => {
        if (auth.currentUser?.uid !== uid) return;
        stopProfile();
        setLoading(true);
        setAuthError(null);
        stopProfile = observeProfile({
          current: () => auth.currentUser?.uid === uid,
          watch: (ready, fail) => onSnapshot(doc(db, 'users', uid), {includeMetadataChanges:true}, snap => {
            if (!snap.metadata.hasPendingWrites && !snap.metadata.fromCache) ready(snap.data());
          }, fail),
          read: async refresh => {
            if (refresh) await account.getIdToken(true);
            const lite = await import('firebase/firestore/lite');
            if (auth.currentUser?.uid !== uid) throw new Error('Session changed');
            const database = lite.getFirestore(auth.app, (firebaseConfig as {firestoreDatabaseId?: string}).firestoreDatabaseId || 'ai-studio-streak-3f2772fc-2e01-4e9a-bb6c-f835e0775244');
            return (await lite.getDoc(lite.doc(database, 'users', uid))).data();
          },
          receive,
          failed: message => {
            setAuthError(message);
            setLoading(false);
          },
        });
      };
      reconnect.current = subscribe;
      if (navigator.onLine === false) {
        setAuthError('The profile service is unreachable. Retry when online.');
        setLoading(false);
      } else subscribe();
    });
    return () => { unsubscribe(); stopProfile(); reconnect.current = () => {}; };
  }, []);

  const logout = useCallback(async () => {
    try {
      trackLogout();
      await fbSignOut(auth);
    } catch (e) {
      console.error('Logout error:', e);
      throw e;
    }
    clearAllLocalData();
    setUser(null);
    setProfile(saveGuestData(createDefaultGuestData()));
  }, []);

  const updateProfile = useCallback(async (data: Partial<UserProfile>) => {
    const isCompleted = data.onboardingCompleted ?? data.hasCompletedOnboarding ?? true;
    const currentUser = auth.currentUser;
    const currentIsGuest = !currentUser || currentUser.isAnonymous;

    // If in guest mode, lock identity
    if (currentIsGuest) {
      const currentGuest = getStoredGuestData() || createDefaultGuestData();
      const updatedGuest = saveGuestData({
        ...currentGuest,
        selectedGoals: data.selectedGoals ?? currentGuest.selectedGoals ?? [],
        routinePreference: data.routinePreference ?? currentGuest.routinePreference,
        appearancePreference: data.appearancePreference ?? currentGuest.appearancePreference,
        onboardingCompleted: Boolean(isCompleted),
        hasCompletedOnboarding: Boolean(isCompleted),
      } as Partial<GuestData>);

      setProfile(updatedGuest);
      return;
    }

    // Publish only confirmed writes. The profile listener handles other tabs.
    await saveUserProfileToFirestore(data, currentUser.uid);
    if (auth.currentUser?.uid !== currentUser.uid) return;
    setAuthError(null);
    setProfile(prev => {
      const name = data.name ?? data.displayName ?? prev?.name ?? '';
      return { ...prev, ...data, name, displayName: name, isGuest: false };
    });
  }, [saveUserProfileToFirestore]);

  const removeProfilePhoto = useCallback(async () => {
    await updateProfile({ avatarUrl: '' });
  }, [updateProfile]);

  const setOnboardingCompleted = useCallback(async (completed: boolean) => {
    await updateProfile({
      onboardingCompleted: completed,
      hasCompletedOnboarding: completed,
    });
  }, [updateProfile]);

  const continueAsGuest = useCallback((customName?: string): GuestData => {
    const newGuest = getStoredGuestData() || createDefaultGuestData(customName);
    saveGuestData(newGuest);
    setProfile(newGuest);
    setUser(null);
    return newGuest;
  }, []);

  const resetGuestSession = useCallback((): GuestData => {
    const newGuest = createDefaultGuestData();
    saveGuestData(newGuest);
    setProfile(newGuest);
    return newGuest;
  }, []);

  const migrateGuestData = useCallback(async (): Promise<MigrationResult | null> => {
    const uid = auth.currentUser?.uid;
    if (!uid || auth.currentUser.isAnonymous) {
      return null;
    }
    if (!hasGuestDataToMigrate()) {
      return {
        success: true,
        migratedCounts: {
          profile: false,
          habits: 0,
          habitLogs: 0,
          tasks: 0,
          goals: 0,
          journal: 0,
          reminders: 0,
        },
        clearedLocalStorage: false,
      };
    }
    return await migrateGuestDataToFirestore(
      uid,
      auth.currentUser?.email || undefined
    );
  }, []);

  const resetOnboarding = useCallback(() => {
    try {
      localStorage.removeItem(LOCAL_STORAGE_ONBOARDING_KEY);
      localStorage.removeItem(LOCAL_STORAGE_PROFILE_KEY);
      localStorage.removeItem(STREAK_GUEST_DATA_KEY);
    } catch {}
    const freshGuest = createDefaultGuestData();
    saveGuestData(freshGuest);
    setProfile(freshGuest);
  }, []);

  const onboardingCompleted = Boolean(profile?.onboardingCompleted || profile?.hasCompletedOnboarding);

  const contextValue = useMemo<AuthContextType>(() => ({
    session,
    userSession: session,
    user,
    profile,
    userProfile: profile,
    guestData: isGuest ? (profile as GuestData) : null,
    isGuest,
    isAuthenticated,
    authState: session.authState,
    profileError: authError,
    retryProfile,
    onboardingCompleted,
    loading,
    logout,
    signOut: logout,
    updateProfile,
    removeProfilePhoto,
    saveUserProfileToFirestore,
    setOnboardingCompleted,
    resetOnboarding,
    continueAsGuest,
    resetGuestSession,
    migrateGuestData,
  }), [
    session,
    authError,
    retryProfile,
    user,
    profile,
    isGuest,
    isAuthenticated,
    onboardingCompleted,
    loading,
    logout,
    updateProfile,
    removeProfilePhoto,
    saveUserProfileToFirestore,
    setOnboardingCompleted,
    resetOnboarding,
    continueAsGuest,
    resetGuestSession,
    migrateGuestData,
  ]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

