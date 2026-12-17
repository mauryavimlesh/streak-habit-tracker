import { GoogleAuthProvider, User, linkWithPopup, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export const GOOGLE_MEET_SCOPES = [
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/meetings.space.settings',
] as const;

export type MeetAccessType = 'ACCESS_TYPE_UNSPECIFIED' | 'OPEN' | 'TRUSTED' | 'RESTRICTED';
export type MeetEntryPointAccess = 'ENTRY_POINT_ACCESS_UNSPECIFIED' | 'ALL' | 'CREATOR_APP_ONLY';

export interface MeetSpaceConfig {
  accessType?: MeetAccessType;
  entryPointAccess?: MeetEntryPointAccess;
}

export interface MeetSpace {
  name: string; // spaces/{spaceId}
  meetingUri: string;
  meetingCode: string;
  config?: MeetSpaceConfig;
  activeConference?: {
    conferenceRecord: string;
  };
}

export interface MeetConferenceRecord {
  name: string; // conferenceRecords/{id}
  startTime?: string;
  endTime?: string;
  expireTime?: string;
  space?: string;
}

export interface MeetParticipant {
  name: string;
  earliestStartTime?: string;
  latestEndTime?: string;
  signedinUser?: {
    user?: string;
    displayName?: string;
  };
  anonymousUser?: {
    displayName?: string;
  };
  phoneUser?: {
    displayName?: string;
  };
}

export interface MeetAuthSnapshot {
  isChecking: boolean;
  needsAuth: boolean;
  user: User | null;
  hasAccessToken: boolean;
}

export class MeetApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'MeetApiError';
    this.status = status;
  }
}

const MEET_API_BASE = 'https://meet.googleapis.com/v2';

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedMeetAccessToken: string | null = null;
let isSigningInForMeet = false;
let authInitialized = false;
let currentFirebaseUser: User | null = auth.currentUser;

const listeners = new Set<(snapshot: MeetAuthSnapshot) => void>();

function buildSnapshot(): MeetAuthSnapshot {
  const validUser = Boolean(currentFirebaseUser && !currentFirebaseUser.isAnonymous);
  const hasToken = Boolean(validUser && cachedMeetAccessToken);
  return {
    isChecking: !authInitialized,
    needsAuth: !hasToken,
    user: validUser ? currentFirebaseUser : null,
    hasAccessToken: hasToken,
  };
}

function notifyListeners() {
  const snap = buildSnapshot();
  listeners.forEach((cb) => {
    try {
      cb(snap);
    } catch (err) {
      console.error('Meet auth listener error:', err);
    }
  });
}

let listenerRegistered = false;
function ensureAuthListener() {
  if (listenerRegistered) return;
  listenerRegistered = true;

  onAuthStateChanged(auth, (user) => {
    authInitialized = true;
    currentFirebaseUser = user;
    if (!user || user.isAnonymous) {
      cachedMeetAccessToken = null;
    } else if (!isSigningInForMeet && !cachedMeetAccessToken) {
      cachedMeetAccessToken = null;
    }
    notifyListeners();
  });
}

export function subscribeMeetAuth(listener: (snapshot: MeetAuthSnapshot) => void): () => void {
  ensureAuthListener();
  listeners.add(listener);
  listener(buildSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function getMeetAccessToken(): string | null {
  return cachedMeetAccessToken;
}

export function clearMeetAccessToken(): void {
  cachedMeetAccessToken = null;
  notifyListeners();
}

export async function connectGoogleMeet(): Promise<{ user: User; accessToken: string }> {
  ensureAuthListener();
  const provider = new GoogleAuthProvider();
  GOOGLE_MEET_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
  });

  isSigningInForMeet = true;
  try {
    let result;
    const activeUser = auth.currentUser;
    if (activeUser && activeUser.isAnonymous) {
      try {
        result = await linkWithPopup(activeUser, provider);
      } catch (linkErr: any) {
        if (linkErr?.code === 'auth/credential-already-in-use') {
          result = await signInWithPopup(auth, provider);
        } else {
          throw linkErr;
        }
      }
    } else {
      result = await signInWithPopup(auth, provider);
    }

    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return a Google Meet access token. Please allow permissions and try again.');
    }

    currentFirebaseUser = result.user;
    authInitialized = true;
    cachedMeetAccessToken = credential.accessToken;
    notifyListeners();

    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningInForMeet = false;
  }
}

export function isSafeMeetUri(uri: string | undefined | null): boolean {
  if (!uri || typeof uri !== 'string') return false;
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'meet.google.com';
  } catch {
    return false;
  }
}

export function normalizeSpaceIdentifier(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() !== 'meet.google.com') return null;
      const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return /^[a-z0-9-]+$/i.test(seg) ? `spaces/${seg}` : null;
    } catch {
      return null;
    }
  }

  const stripped = trimmed.replace(/^spaces\//i, '');
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(stripped)) {
    return null;
  }
  return `spaces/${stripped}`;
}

async function meetFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = cachedMeetAccessToken;
  if (!token) {
    throw new MeetApiError('Google Meet authorization is required.', 401);
  }

  const headers = new Headers(init?.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${MEET_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearMeetAccessToken();
    throw new MeetApiError('Your Google Meet session expired. Please reconnect with Google.', 401);
  }

  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = {};
  }

  if (!response.ok) {
    const apiMessage = json?.error?.message || `Google Meet API error (${response.status})`;
    throw new MeetApiError(apiMessage, response.status);
  }

  return json as T;
}

export async function createMeetSpace(config?: MeetSpaceConfig): Promise<MeetSpace> {
  const body = config && (config.accessType || config.entryPointAccess) ? { config } : {};
  return meetFetch<MeetSpace>('/spaces', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function getMeetSpace(spaceNameOrCode: string): Promise<MeetSpace> {
  const normalized = normalizeSpaceIdentifier(spaceNameOrCode);
  if (!normalized) {
    throw new MeetApiError('Enter a valid Google Meet link or space code (e.g. abc-defg-hij).', 400);
  }
  const spaceId = normalized.slice('spaces/'.length);
  return meetFetch<MeetSpace>(`/spaces/${encodeURIComponent(spaceId)}`, {
    method: 'GET',
  });
}

export async function updateMeetSpaceSettings(
  spaceName: string,
  config: Required<Pick<MeetSpaceConfig, 'accessType' | 'entryPointAccess'>>
): Promise<MeetSpace> {
  const normalized = normalizeSpaceIdentifier(spaceName);
  if (!normalized) {
    throw new MeetApiError('Invalid Google Meet space identifier.', 400);
  }
  const spaceId = normalized.slice('spaces/'.length);
  return meetFetch<MeetSpace>(
    `/spaces/${encodeURIComponent(spaceId)}?updateMask=config.accessType,config.entryPointAccess`,
    {
      method: 'PATCH',
      body: JSON.stringify({ config }),
    }
  );
}

export async function endActiveMeetConference(spaceName: string): Promise<void> {
  const normalized = normalizeSpaceIdentifier(spaceName);
  if (!normalized) {
    throw new MeetApiError('Invalid Google Meet space identifier.', 400);
  }
  const spaceId = normalized.slice('spaces/'.length);
  await meetFetch<Record<string, unknown>>(
    `/spaces/${encodeURIComponent(spaceId)}:endActiveConference`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}

export async function listConferenceRecords(pageSize = 10): Promise<MeetConferenceRecord[]> {
  const data = await meetFetch<{ conferenceRecords?: MeetConferenceRecord[] }>(
    `/conferenceRecords?pageSize=${Math.min(25, Math.max(1, pageSize))}`,
    { method: 'GET' }
  );
  return Array.isArray(data.conferenceRecords) ? data.conferenceRecords : [];
}

export async function listConferenceParticipants(
  conferenceRecordName: string,
  pageSize = 20
): Promise<MeetParticipant[]> {
  const recordId = conferenceRecordName.replace(/^conferenceRecords\//, '');
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(recordId)) {
    throw new MeetApiError('Invalid conference record identifier.', 400);
  }
  const data = await meetFetch<{ participants?: MeetParticipant[] }>(
    `/conferenceRecords/${encodeURIComponent(recordId)}/participants?pageSize=${Math.min(50, Math.max(1, pageSize))}`,
    { method: 'GET' }
  );
  return Array.isArray(data.participants) ? data.participants : [];
}
