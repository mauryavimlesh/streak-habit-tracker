import { useState, useEffect } from 'react';
import { collection, query, where, limit, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { PublicUserProfile, normalizeUsername } from './usernameService';
import { logFirestoreRead } from './firestoreLogger';

/**
 * Standard debounce utility
 */
export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
    }, delay);
  };
}

/**
 * Perform safe, normalized prefix query on 'usernames' collection.
 * This is 100% safe as the 'usernames' collection contains NO private user data.
 */
async function searchByUsernamePrefix(
  cleanQuery: string,
  limitCount: number = 8
): Promise<PublicUserProfile[]> {
  const normQuery = normalizeUsername(cleanQuery);
  if (!normQuery || normQuery.length < 2) return [];

  const usernamesColl = collection(db, 'usernames');
  const q = query(
    usernamesColl,
    where('normalized', '>=', normQuery),
    where('normalized', '<=', normQuery + '\uf8ff'),
    limit(limitCount)
  );

  logFirestoreRead('searchService:searchByUsernamePrefix', `usernames (prefix: ${normQuery})`);
  const snapshot = await getDocs(q);
  const matchedUsers: PublicUserProfile[] = [];

  for (const d of snapshot.docs) {
    const data = d.data();
    
    // Fetch only safe public profile fields from the user document
    try {
      const uSnap = await getDoc(doc(db, 'users', data.uid));
      if (uSnap.exists()) {
        const uData = uSnap.data();

        // Enforce user privacy settings: respect allowDiscovery
        if (uData.privacy?.allowDiscovery === 'nobody' || uData.allowDiscovery === 'nobody') {
          continue;
        }

        matchedUsers.push({
          uid: data.uid,
          username: data.username || d.id,
          normalizedUsername: data.normalized || d.id,
          displayName: uData.displayName || uData.name || data.username,
          avatarUrl: uData.avatarUrl || '',
          streak: uData.streak || 0,
          lifetimeXP: uData.lifetimeXP || 0,
          level: uData.level || 1,
          momentum: uData.momentum || 0,
        });
      } else {
        matchedUsers.push({
          uid: data.uid,
          username: data.username || d.id,
          normalizedUsername: data.normalized || d.id,
          displayName: data.username || d.id,
        });
      }
    } catch (err) {
      console.warn(`Could not resolve details for matching user ${data.uid}:`, err);
      matchedUsers.push({
        uid: data.uid,
        username: data.username || d.id,
        normalizedUsername: data.normalized || d.id,
        displayName: data.username || d.id,
      });
    }
  }

  return matchedUsers;
}

/**
 * Perform safe, normalized prefix query on 'users' collection by displayName.
 * Extracts strictly safe, non-private fields.
 */
async function searchByNamePrefix(
  cleanQuery: string,
  limitCount: number = 8
): Promise<PublicUserProfile[]> {
  const trimmed = cleanQuery.trim();
  if (!trimmed || trimmed.length < 2) return [];

  const usersColl = collection(db, 'users');
  const termCapitalized = trimmed.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

  const queryCapitalized = query(
    usersColl,
    where('displayName', '>=', termCapitalized),
    where('displayName', '<=', termCapitalized + '\uf8ff'),
    limit(limitCount)
  );

  logFirestoreRead('searchService:searchByNamePrefix', `users (displayName prefix)`);
  const snapshot = await getDocs(queryCapitalized);
  const matchedUsers: PublicUserProfile[] = [];

  for (const d of snapshot.docs) {
    const uData = d.data();
    if (!uData.userName) continue; // Skip accounts without registered usernames

    // Respect privacy settings
    if (uData.privacy?.allowDiscovery === 'nobody' || uData.allowDiscovery === 'nobody') {
      continue;
    }

    matchedUsers.push({
      uid: d.id,
      username: uData.userName,
      normalizedUsername: uData.userName.toLowerCase(),
      displayName: uData.displayName || uData.name || uData.userName,
      avatarUrl: uData.avatarUrl || '',
      streak: uData.streak || 0,
      lifetimeXP: uData.lifetimeXP || 0,
      level: uData.level || 1,
      momentum: uData.momentum || 0,
    });
  }

  return matchedUsers;
}

/**
 * Complete performant, non-private search dispatcher
 */
export async function performSecureSearch(
  queryStr: string,
  currentUid?: string
): Promise<PublicUserProfile[]> {
  const trimmed = queryStr.trim();
  if (!trimmed || trimmed.length < 2) return [];

  const cleanQuery = trimmed.replace(/^@/, '').trim();
  const isUsernameSearch = trimmed.startsWith('@') || !trimmed.includes(' ');

  const resultsMap = new Map<string, PublicUserProfile>();

  try {
    // 1. Exact username check for fast O(1) resolution
    if (cleanQuery.length >= 2) {
      const normUsername = normalizeUsername(cleanQuery);
      if (normUsername) {
        const uNameDoc = await getDoc(doc(db, 'usernames', normUsername));
        if (uNameDoc.exists()) {
          const uData = uNameDoc.data();
          if (uData?.uid && (!currentUid || uData.uid !== currentUid)) {
            const uSnap = await getDoc(doc(db, 'users', uData.uid));
            if (uSnap.exists()) {
              const userDocData = uSnap.data();
              if (userDocData.privacy?.allowDiscovery !== 'nobody' && userDocData.allowDiscovery !== 'nobody') {
                resultsMap.set(uData.uid, {
                  uid: uData.uid,
                  username: uData.username || normUsername,
                  normalizedUsername: normUsername,
                  displayName: userDocData.displayName || userDocData.name || uData.username || normUsername,
                  avatarUrl: userDocData.avatarUrl || '',
                  streak: userDocData.streak || 0,
                  lifetimeXP: userDocData.lifetimeXP || 0,
                  level: userDocData.level || 1,
                  momentum: userDocData.momentum || 0,
                });
              }
            }
          }
        }
      }
    }

    // 2. Prefix search on usernames
    if (isUsernameSearch) {
      const usernameMatches = await searchByUsernamePrefix(cleanQuery);
      for (const user of usernameMatches) {
        if (!currentUid || user.uid !== currentUid) {
          if (!resultsMap.has(user.uid)) {
            resultsMap.set(user.uid, user);
          }
        }
      }
    }

    // 3. Prefix search on display names
    const nameMatches = await searchByNamePrefix(cleanQuery);
    for (const user of nameMatches) {
      if (!currentUid || user.uid !== currentUid) {
        if (!resultsMap.has(user.uid)) {
          resultsMap.set(user.uid, user);
        }
      }
    }
  } catch (error) {
    console.error('Secure search dispatch failed:', error);
  }

  return Array.from(resultsMap.values());
}

/**
 * React Hook that coordinates debouncing, state management, and 
 * performant user discovery without exposing private user data.
 */
export function useUserSearch(currentUid?: string, debounceDelay: number = 300) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [results, setResults] = useState<PublicUserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, debounceDelay);

    return () => {
      clearTimeout(handler);
    };
  }, [searchQuery, debounceDelay]);

  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!trimmed || trimmed.length < 2) {
      setResults([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    performSecureSearch(trimmed, currentUid)
      .then((users) => {
        if (isMounted) {
          setResults(users);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err?.message || 'Failed to search users.');
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [debouncedQuery, currentUid]);

  return {
    searchQuery,
    setSearchQuery,
    debouncedQuery,
    results,
    isLoading,
    error,
  };
}
