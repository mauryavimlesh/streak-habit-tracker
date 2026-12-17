import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  PhoneOff,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  clearMeetAccessToken,
  connectGoogleMeet,
  createMeetSpace,
  endActiveMeetConference,
  getMeetSpace,
  isSafeMeetUri,
  listConferenceParticipants,
  listConferenceRecords,
  MeetAccessType,
  MeetApiError,
  MeetAuthSnapshot,
  MeetConferenceRecord,
  MeetEntryPointAccess,
  MeetParticipant,
  MeetSpace,
  subscribeMeetAuth,
  updateMeetSpaceSettings,
} from '../../lib/googleMeetService';

export interface GoogleMeetPanelProps {
  onBack?: () => void;
  activeChatTitle?: string;
  onShareMeetToChat?: (space: MeetSpace) => Promise<void> | void;
}

type ConfirmAction =
  | {
      kind: 'create';
      title: string;
      description: string;
      confirmLabel: string;
      accessType: MeetAccessType;
      entryPointAccess: MeetEntryPointAccess;
    }
  | {
      kind: 'updateSettings';
      title: string;
      description: string;
      confirmLabel: string;
      spaceName: string;
      accessType: MeetAccessType;
      entryPointAccess: MeetEntryPointAccess;
    }
  | {
      kind: 'endConference';
      title: string;
      description: string;
      confirmLabel: string;
      spaceName: string;
    };

function formatIsoTime(iso?: string): string {
  if (!iso) return 'In progress';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getParticipantLabel(p: MeetParticipant): string {
  return (
    p.signedinUser?.displayName ||
    p.anonymousUser?.displayName ||
    p.phoneUser?.displayName ||
    'Guest participant'
  );
}

export function GoogleMeetPanel({
  onBack,
  activeChatTitle,
  onShareMeetToChat,
}: GoogleMeetPanelProps) {
  const [authState, setAuthState] = useState<MeetAuthSnapshot>({
    isChecking: true,
    needsAuth: true,
    user: null,
    hasAccessToken: false,
  });
  const [isConnecting, setIsConnecting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Create & Lookup state
  const [createAccessType, setCreateAccessType] = useState<MeetAccessType>('TRUSTED');
  const [createEntryPoint, setCreateEntryPoint] = useState<MeetEntryPointAccess>('ALL');
  const [lookupInput, setLookupInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  // Active space & editable settings
  const [activeSpace, setActiveSpace] = useState<MeetSpace | null>(null);
  const [editAccessType, setEditAccessType] = useState<MeetAccessType>('TRUSTED');
  const [editEntryPoint, setEditEntryPoint] = useState<MeetEntryPointAccess>('ALL');
  const [copiedUri, setCopiedUri] = useState(false);
  const [sharingToChat, setSharingToChat] = useState(false);

  // Conference records (real Workspace data)
  const [records, setRecords] = useState<MeetConferenceRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [expandedRecordName, setExpandedRecordName] = useState<string | null>(null);
  const [participantsByRecord, setParticipantsByRecord] = useState<Record<string, MeetParticipant[]>>({});
  const [loadingParticipantsFor, setLoadingParticipantsFor] = useState<string | null>(null);

  // Errors & confirmation modal
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmAction | null>(null);
  const [mutating, setMutating] = useState(false);

  useEffect(() => {
    return subscribeMeetAuth(setAuthState);
  }, []);

  const syncSpaceSelection = (space: MeetSpace) => {
    setActiveSpace(space);
    setEditAccessType(space.config?.accessType || 'TRUSTED');
    setEditEntryPoint(space.config?.entryPointAccess || 'ALL');
  };

  const fetchConferenceRecords = useCallback(async () => {
    if (!authState.hasAccessToken) return;
    setLoadingRecords(true);
    setApiError(null);
    try {
      const list = await listConferenceRecords(10);
      setRecords(list);
    } catch (err: any) {
      if (err instanceof MeetApiError && err.status === 401) {
        setAuthNotice(err.message);
      } else {
        setApiError(err?.message || 'Unable to load Google Meet conference records.');
      }
    } finally {
      setLoadingRecords(false);
    }
  }, [authState.hasAccessToken]);

  useEffect(() => {
    if (authState.hasAccessToken) {
      fetchConferenceRecords();
    } else {
      setRecords([]);
      setActiveSpace(null);
      setExpandedRecordName(null);
      setParticipantsByRecord({});
    }
  }, [authState.hasAccessToken, fetchConferenceRecords]);

  const handleGoogleConnect = async () => {
    setIsConnecting(true);
    setAuthNotice(null);
    setApiError(null);
    try {
      await connectGoogleMeet();
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthNotice('Sign-in popup was blocked by your browser. Please allow popups and try again.');
      } else {
        setAuthNotice(err?.message || 'Could not connect Google Meet. Please try again.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleLookupSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    setLookupBusy(true);
    setApiError(null);
    setStatusMessage(null);
    try {
      const space = await getMeetSpace(lookupInput);
      syncSpaceSelection(space);
      setLookupInput('');
    } catch (err: any) {
      if (err instanceof MeetApiError && err.status === 401) {
        setAuthNotice(err.message);
      } else {
        setApiError(err?.message || 'Could not find that Google Meet space.');
      }
    } finally {
      setLookupBusy(false);
    }
  };

  const handleToggleParticipants = async (recordName: string) => {
    if (expandedRecordName === recordName) {
      setExpandedRecordName(null);
      return;
    }
    setExpandedRecordName(recordName);
    if (participantsByRecord[recordName]) return;

    setLoadingParticipantsFor(recordName);
    try {
      const people = await listConferenceParticipants(recordName, 20);
      setParticipantsByRecord((prev) => ({ ...prev, [recordName]: people }));
    } catch (err: any) {
      setApiError(err?.message || 'Failed to load participants for this conference.');
    } finally {
      setLoadingParticipantsFor(null);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm || mutating) return;
    setMutating(true);
    setApiError(null);
    setStatusMessage(null);
    try {
      if (pendingConfirm.kind === 'create') {
        const created = await createMeetSpace({
          accessType: pendingConfirm.accessType,
          entryPointAccess: pendingConfirm.entryPointAccess,
        });
        syncSpaceSelection(created);
        setStatusMessage(`Created Google Meet space (${created.meetingCode}).`);
        fetchConferenceRecords();
      } else if (pendingConfirm.kind === 'updateSettings') {
        const updated = await updateMeetSpaceSettings(pendingConfirm.spaceName, {
          accessType: pendingConfirm.accessType,
          entryPointAccess: pendingConfirm.entryPointAccess,
        });
        syncSpaceSelection(updated);
        setStatusMessage('Updated Google Meet space settings.');
      } else if (pendingConfirm.kind === 'endConference') {
        await endActiveMeetConference(pendingConfirm.spaceName);
        const refreshed = await getMeetSpace(pendingConfirm.spaceName);
        syncSpaceSelection(refreshed);
        setStatusMessage('Active Google Meet conference ended.');
        fetchConferenceRecords();
      }
      setPendingConfirm(null);
    } catch (err: any) {
      setPendingConfirm(null);
      if (err instanceof MeetApiError && err.status === 401) {
        setAuthNotice(err.message);
      } else {
        setApiError(err?.message || 'Google Meet request failed.');
      }
    } finally {
      setMutating(false);
    }
  };

  const handleCopyUri = async (uri: string) => {
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      setStatusMessage(`Meeting link: ${uri}`);
    }
  };

  const handleShareChat = async () => {
    if (!activeSpace || !onShareMeetToChat) return;
    setSharingToChat(true);
    try {
      await onShareMeetToChat(activeSpace);
      setStatusMessage(`Shared Meet link to ${activeChatTitle || 'chat'}.`);
    } catch {
      setApiError('Failed to post Google Meet link to chat.');
    } finally {
      setSharingToChat(false);
    }
  };

  if (authState.isChecking) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-text-muted gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-accent-primary" />
        <span className="text-xs font-medium">Checking Google Meet connection...</span>
      </div>
    );
  }

  if (authState.needsAuth) {
    return (
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex flex-col items-center justify-center">
        {onBack && (
          <div className="w-full max-w-md mb-4 lg:hidden">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Connect</span>
            </button>
          </div>
        )}

        <div className="w-full max-w-md rounded-3xl bg-[#10141e] border border-white/10 p-6 sm:p-7 shadow-2xl text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-accent-primary/15 border border-accent-primary/30 flex items-center justify-center mx-auto text-accent-primary">
            <Video className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              Connect Google Meet
            </h2>
            <p className="text-xs text-[#8c94a8] leading-relaxed">
              Sign in with Google to create Meet study rooms, manage call access settings, and inspect your real Google Meet conference history with your permission.
            </p>
          </div>

          {authNotice && (
            <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs text-left">
              {authNotice}
            </div>
          )}

          <div className="space-y-2 text-left">
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-white/90">
              <Plus className="w-4 h-4 text-accent-primary shrink-0" />
              <span>Create live Google Meet links for accountability groups</span>
            </div>
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-white/90">
              <Settings className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Configure space access (Open, Trusted, Restricted)</span>
            </div>
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-white/90">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Inspect session history & end active calls safely</span>
            </div>
          </div>

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={handleGoogleConnect}
              disabled={isConnecting}
              className="gsi-material-button w-full max-w-[280px]"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  {isConnecting ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#1f1f1f]" />
                  ) : (
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  )}
                </div>
                <span className="gsi-material-button-contents">
                  {isConnecting ? 'Connecting...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
              aria-label="Back to Connect tabs"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-10 h-10 rounded-2xl bg-accent-primary/15 border border-accent-primary/30 flex items-center justify-center text-accent-primary">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              Google Meet Study Rooms
            </h2>
            <p className="text-[11px] text-[#8c94a8]">
              Connected as {authState.user?.email || authState.user?.displayName || 'Google Account'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchConferenceRecords}
            disabled={loadingRecords}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={clearMeetAccessToken}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-red-500/15 text-xs font-semibold text-text-secondary hover:text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
            title="Disconnect Google Meet session"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Disconnect</span>
          </button>
        </div>
      </div>

      {/* Notices & Errors */}
      {apiError && (
        <div role="alert" className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-xs text-red-200">
          <span>{apiError}</span>
          <button
            type="button"
            onClick={fetchConferenceRecords}
            className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 font-semibold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-3 text-xs text-emerald-200">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
            aria-label="Dismiss status message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create & Lookup Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Create Space Card */}
        <section className="p-4 rounded-2xl bg-[#10141f] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Start New Google Meet</h3>
            <span className="text-[10px] font-semibold text-accent-primary px-2 py-0.5 rounded-full bg-accent-primary/10 border border-accent-primary/20">
              Meet v2
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1 text-[11px] text-[#8c94a8]">
              <span>Access Type</span>
              <select
                value={createAccessType}
                onChange={(e) => setCreateAccessType(e.target.value as MeetAccessType)}
                className="w-full bg-[#090c14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-accent-primary/50"
              >
                <option value="OPEN">Open (anyone with link)</option>
                <option value="TRUSTED">Trusted (org + invited)</option>
                <option value="RESTRICTED">Restricted (invited only)</option>
              </select>
            </label>

            <label className="space-y-1 text-[11px] text-[#8c94a8]">
              <span>Entry Points</span>
              <select
                value={createEntryPoint}
                onChange={(e) => setCreateEntryPoint(e.target.value as MeetEntryPointAccess)}
                className="w-full bg-[#090c14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-accent-primary/50"
              >
                <option value="ALL">All Google Meet links</option>
                <option value="CREATOR_APP_ONLY">Creator App Only</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() =>
              setPendingConfirm({
                kind: 'create',
                title: 'Create Google Meet Space?',
                description: `This will create a new Google Meet room in your Google account with "${createAccessType}" access and "${createEntryPoint}" entry points.`,
                confirmLabel: 'Create Space',
                accessType: createAccessType,
                entryPointAccess: createEntryPoint,
              })
            }
            className="w-full py-2.5 px-4 rounded-xl bg-accent-primary hover:opacity-90 text-black font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Meet Space</span>
          </button>
        </section>

        {/* Lookup Existing Space Card */}
        <section className="p-4 rounded-2xl bg-[#10141f] border border-white/10 space-y-3">
          <h3 className="text-sm font-bold text-white">Inspect Existing Space</h3>
          <p className="text-xs text-[#8c94a8]">
            Paste a meeting code (e.g. abc-defg-hij) or meet.google.com link to view live status and adjust settings.
          </p>
          <form onSubmit={handleLookupSpace} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8c94a8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="abc-defg-hij or https://meet.google.com/..."
                className="w-full bg-[#090c14] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#6a7285] focus:outline-none focus:border-accent-primary/50"
              />
            </div>
            <button
              type="submit"
              disabled={lookupBusy || !lookupInput.trim()}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {lookupBusy ? 'Loading...' : 'Load'}
            </button>
          </form>
        </section>
      </div>

      {/* Selected / Active Space Card */}
      {activeSpace && (
        <section className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-accent-primary/10 via-[#10141f] to-[#10141f] border border-accent-primary/30 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-accent-primary">
                  Selected Space
                </span>
                {activeSpace.activeConference ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                    Live Call Active
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-semibold text-[#8c94a8]">
                    Standby
                  </span>
                )}
              </div>
              <h3 className="text-lg font-extrabold text-white mt-0.5 font-mono">
                {activeSpace.meetingCode}
              </h3>
              {isSafeMeetUri(activeSpace.meetingUri) && (
                <p className="text-xs text-cyan-300 break-all">{activeSpace.meetingUri}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isSafeMeetUri(activeSpace.meetingUri) && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCopyUri(activeSpace.meetingUri)}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedUri ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUri ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <a
                    href={activeSpace.meetingUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-accent-primary hover:opacity-90 text-xs font-bold text-black inline-flex items-center gap-1.5"
                  >
                    <span>Join in Meet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </>
              )}
              {onShareMeetToChat && isSafeMeetUri(activeSpace.meetingUri) && (
                <button
                  type="button"
                  disabled={sharingToChat}
                  onClick={handleShareChat}
                  className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-xs font-bold text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sharingToChat ? 'Posting...' : `Post to ${activeChatTitle || 'Chat'}`}</span>
                </button>
              )}
            </div>
          </div>

          {/* Space Settings Update */}
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[140px] space-y-1 text-[11px] text-[#8c94a8]">
              <span>Space Access Setting</span>
              <select
                value={editAccessType}
                onChange={(e) => setEditAccessType(e.target.value as MeetAccessType)}
                className="w-full bg-[#090c14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="OPEN">Open</option>
                <option value="TRUSTED">Trusted</option>
                <option value="RESTRICTED">Restricted</option>
              </select>
            </label>

            <label className="flex-1 min-w-[140px] space-y-1 text-[11px] text-[#8c94a8]">
              <span>Entry Point Setting</span>
              <select
                value={editEntryPoint}
                onChange={(e) => setEditEntryPoint(e.target.value as MeetEntryPointAccess)}
                className="w-full bg-[#090c14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="ALL">All</option>
                <option value="CREATOR_APP_ONLY">Creator App Only</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() =>
                setPendingConfirm({
                  kind: 'updateSettings',
                  title: 'Update Google Meet Space Settings?',
                  description: `Change "${activeSpace.meetingCode}" access type to ${editAccessType} and entry points to ${editEntryPoint}?`,
                  confirmLabel: 'Save Settings',
                  spaceName: activeSpace.name,
                  accessType: editAccessType,
                  entryPointAccess: editEntryPoint,
                })
              }
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
            >
              Update Settings
            </button>

            {activeSpace.activeConference && (
              <button
                type="button"
                onClick={() =>
                  setPendingConfirm({
                    kind: 'endConference',
                    title: 'End Active Google Meet Call?',
                    description: `Ending "${activeSpace.meetingCode}" will immediately disconnect all active participants from this Google Meet conference.`,
                    confirmLabel: 'End Active Call',
                    spaceName: activeSpace.name,
                  })
                }
                className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-xs font-bold text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>End Active Call</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Recent Conference Records */}
      <section className="p-4 rounded-2xl bg-[#10141f] border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent-primary" />
            <span>Recent Google Meet Conferences</span>
          </h3>
          <span className="text-[11px] text-[#8c94a8]">{records.length} records</span>
        </div>

        {loadingRecords ? (
          <div className="space-y-2" aria-label="Loading conference records">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-white/[0.02] border border-white/5 text-xs text-[#8c94a8]">
            No recent Google Meet conference records were returned for this account yet. Create a Meet space above to host a study session.
          </div>
        ) : (
          <div className="space-y-2">
            {records.map((rec) => {
              const isExpanded = expandedRecordName === rec.name;
              const participants = participantsByRecord[rec.name] || [];
              const spaceId = rec.space?.replace(/^spaces\//, '') || rec.name;

              return (
                <div key={rec.name} className="rounded-xl bg-[#090c14] border border-white/10 overflow-hidden">
                  <div className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white font-mono">{spaceId}</div>
                      <div className="text-[11px] text-[#8c94a8]">
                        Started: {formatIsoTime(rec.startTime)} · Ended: {formatIsoTime(rec.endTime)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {rec.space && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const loaded = await getMeetSpace(rec.space!);
                              syncSpaceSelection(loaded);
                            } catch (err: any) {
                              setApiError(err?.message || 'Unable to inspect space.');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Manage Space
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleParticipants(rec.name)}
                        className="px-2.5 py-1.5 rounded-lg bg-accent-primary/10 hover:bg-accent-primary/20 text-[11px] font-semibold text-accent-primary inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Users className="w-3 h-3" />
                        <span>{isExpanded ? 'Hide Participants' : 'Participants'}</span>
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3 pb-3 pt-2 border-t border-white/5 space-y-1.5">
                      {loadingParticipantsFor === rec.name ? (
                        <div className="text-[11px] text-[#8c94a8] flex items-center gap-1.5">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Loading participants...</span>
                        </div>
                      ) : participants.length === 0 ? (
                        <div className="text-[11px] text-[#8c94a8]">No participant entries found.</div>
                      ) : (
                        participants.map((p) => (
                          <div
                            key={p.name}
                            className="flex items-center justify-between text-[11px] py-1 px-2 rounded-lg bg-white/[0.03]"
                          >
                            <span className="font-semibold text-white">{getParticipantLabel(p)}</span>
                            <span className="text-[#8c94a8]">{formatIsoTime(p.earliestStartTime)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Explicit Confirmation Modal for Mutating Google Meet API Actions */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={pendingConfirm.title}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#121622] border border-white/15 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-extrabold text-white">{pendingConfirm.title}</h3>
              <button
                type="button"
                onClick={() => !mutating && setPendingConfirm(null)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-text-secondary cursor-pointer"
                aria-label="Cancel action"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#a1a9bd] leading-relaxed">{pendingConfirm.description}</p>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setPendingConfirm(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={executeConfirmedAction}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  pendingConfirm.kind === 'endConference'
                    ? 'bg-red-500 hover:bg-red-400 text-white'
                    : 'bg-accent-primary hover:opacity-90 text-black'
                }`}
              >
                {mutating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{mutating ? 'Working...' : pendingConfirm.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
