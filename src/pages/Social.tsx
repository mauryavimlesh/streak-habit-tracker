import { PublicLibrary } from '../social/PublicLibrary';
import { Library } from '../social/Library';
import { displayTime } from '../social/core';
import { Direct, Preview } from '../social/Thread';
import { MeetJoin } from '../social/MeetJoin';
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router';
import { addDoc, collection, deleteDoc, setDoc, updateDoc, where } from 'firebase/firestore';
import {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Ellipsis,
  Flag,
  Flame,
  LayoutGrid,
  List,
  MessageCircle,
  Plus,
  Radio,
  Search,
  Share2,
  Sparkles,
  Trophy,
  UserRoundPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import { saveLocalFriends, FriendRelation } from '../lib/socialService';
import { PublicUserProfile, searchPeople } from '../lib/usernameService';
import {
  calculateChallengeProgressFromHabits,
  getLocalChallenges,
  joinChallenge,
} from '../lib/challengeService';
import { readLocalHabits, readLocalLogs } from '../lib/habitService';
import { calculateGlobalHabitStreak } from '../lib/habitEngine';
import { getStoredLifetimeXP, calculateLevel } from '../lib/xpService';
import { getOrInitUserInvite } from '../lib/inviteService';
import { accept, requestFriend, disconnect, publish, ref, stamp } from '../social/cloud';
import { codeValid } from '../social/core';
import { Avatar, Drawer, Run, Row, Share, useRows, useRecord } from '../social/ui';
import { RoomList, Session } from '../social/Focus';
import { Board, Summary } from '../social/Board';
import ShareModal from '../components/social/ShareModal';
import '../social/style.css';
import '../social/connect2.css';

type Density = 'rich' | 'compact';

export default function Social() {
  const [attempt, retry] = useState(0);
  return <ConnectScreen key={attempt} reconnect={() => retry((n) => n + 1)} />;
}

function ConnectScreen({ reconnect }: { key?: number; reconnect: () => void }) {
  const { user, profile } = useAuth();
  const me = { uid: user?.uid || '', handle: profile?.userName || '' };
  const rawName = profile?.displayName || profile?.name || 'Explorer';
  const displayName = rawName.replace(/^Guest\s+/i, '').trim() || 'Explorer';
  const nav = useNavigate();
  const [q] = useSearchParams();
  const solo = useLocation().pathname === '/focus';
  const code = q.get('room') || '';
  const room = codeValid(code) ? code : '';
  const requested = q.get('tab');

  // Map legacy & new URL tabs smoothly into the 4-tab social shell
  const effectiveView = room
    ? 'rooms'
    : requested === 'library'
      ? 'library'
      : requested === 'rooms'
        ? 'rooms'
        : requested === 'friends'
          ? 'inbox'
          : requested === 'rankings'
            ? 'rankings'
            : requested === 'challenges'
              ? 'challenges'
              : 'feed';

  const activeNavTab: 'feed' | 'rooms' | 'inbox' | 'leagues' =
    effectiveView === 'library' || effectiveView === 'rooms'
      ? 'rooms'
      : effectiveView === 'inbox'
        ? 'inbox'
        : effectiveView === 'rankings' || effectiveView === 'challenges'
          ? 'leagues'
          : 'feed';

  const [panel, open] = useState(
    q.has('blocked') ? 'blocked' : q.has('requests') ? 'requests' : q.has('find') ? 'search' : '',
  );
  const [term, edit] = useState(q.get('find') || '');
  const [selected, pick] = useState<Row | null>(null);
  const [matches, show] = useState<PublicUserProfile[]>([]);
  const [searching, wait] = useState(false);
  const [classic, showClassic] = useState(false);
  const [summary, showSummary] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [quota, setQuota] = useState(false);
  const [busy, work] = useState(false);
  const [notice, say] = useState('');
  const [issue, warn] = useState('');
  const [invite, link] = useState('');
  const [challenges, setChallenges] = useState(getLocalChallenges);
  const [density, setDensity] = useState<Density>(() => {
    try {
      return localStorage.getItem('c2_density') === 'compact' ? 'compact' : 'rich';
    } catch {
      return 'rich';
    }
  });
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('recent:' + me.uid) || '[]');
    } catch {
      return [];
    }
  });

  const switchDensity = (d: Density) => {
    setDensity(d);
    try {
      localStorage.setItem('c2_density', d);
    } catch {}
  };

  const viewProfile = (row: Row) => {
    pick(row);
    open('friend');
  };

  const fail = (e: any) => {
    if (e?.name === 'AbortError') return;
    if (String(e?.code).split('/').pop() === 'resource-exhausted') {
      setQuota(true);
      warn('Cloud usage limit reached. Group sync is paused until capacity returns.');
      return;
    }
    const errCode = String(e?.code || '').split('/').pop()!;
    const errors: Record<string, string> = {
      'permission-denied': 'Access denied. Check your group membership.',
      unauthenticated: 'Your session expired. Sign in again.',
      unavailable: 'Sync is temporarily unavailable. You can still join Google Meet.',
      'deadline-exceeded': 'Sync took too long. Try reconnecting.',
      'failed-precondition': 'This data needs a server update before it can load.',
      'invalid-argument': 'Check the details and try again.',
    };
    warn(
      navigator.onLine === false
        ? 'Offline. Your local timer is available.'
        : errors[errCode] || (errCode ? 'Sync paused (' + errCode + ').' : e?.message || 'Please try again.'),
    );
  };

  useEffect(() => {
    showClassic(false);
    showSummary(false);
  }, [effectiveView, solo, room]);

  const inFlight = React.useRef(false);
  const run: Run = async (fn, success) => {
    if (inFlight.current) return;
    inFlight.current = true;
    work(true);
    warn('');
    say('');
    try {
      await fn();
      if (success) say(success);
    } catch (e) {
      fail(e);
    } finally {
      inFlight.current = false;
      work(false);
    }
  };

  const localOnly = solo && !room && q.get('local') === '1';
  const uid = localOnly ? '' : me.uid;
  const needRequests = !solo && (activeNavTab === 'feed' || activeNavTab === 'inbox' || ['search', 'requests', 'friend'].includes(panel));
  const [limited, setLimited] = useState(false);
  const cloudError = (error: any) => {
    if (error.code === 'permission-denied') setLimited(true);
    else fail(error);
  };

  const clock = useRecord(uid ? 'focusClocks/' + uid : '', cloudError);
  const friendStats = useRecord(panel === 'friend' && selected?.friendUid ? 'focusScores/' + selected.friendUid : '', fail);
  const mine = useRecord(uid ? 'focusScores/' + uid : '', cloudError);
  const friends = useRows(uid && !solo && effectiveView !== 'library' ? 'friends' : '', fail, where('userId', '==', uid));
  const incoming = useRows(uid && needRequests ? 'friend_requests' : '', fail, where('receiverUid', '==', uid), where('status', '==', 'pending'));
  const outgoing = useRows(uid && needRequests ? 'friend_requests' : '', fail, where('senderUid', '==', uid), where('status', '==', 'pending'));
  const signals = useRows(uid && (activeNavTab === 'feed' || activeNavTab === 'inbox') ? 'studySignals' : '', cloudError, where('to', '==', uid));
  const blocks = useRows(uid && !solo ? 'users/' + uid + '/blocked' : '', fail);

  const lastRoom = localStorage.getItem('room:' + uid) || '';
  const sharedId = !limited && !solo && (activeNavTab === 'feed' || activeNavTab === 'inbox') && codeValid(lastRoom) ? lastRoom : '';
  const forgetOldRoom = (e: any) => {
    if (e.code === 'permission-denied' || e.code === 'not-found') {
      localStorage.removeItem('room:' + uid);
      setNow(Date.now());
    } else fail(e);
  };
  const shared = useRecord(sharedId ? 'studyRooms/' + sharedId : '', forgetOldRoom);
  const joined = useRecord(sharedId && shared && !shared.closed && shared.started ? 'studyRooms/' + sharedId + '/people/' + uid : '', forgetOldRoom);
  const recentRoom = sharedId && joined && shared && !shared.closed ? shared : null;
  const blocked = blocks.map((b) => b.id);
  const visibleFriends = friends.filter((f) => f.status === 'accepted' && !blocked.includes(f.friendUid));

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!recentRoom) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [recentRoom?.id]);

  const live = !!recentRoom?.started && recentRoom.started.toMillis() + recentRoom.minutes * 60000 > now;
  const participants = useRows(live ? 'studyRooms/' + sharedId + '/people' : '', forgetOldRoom);
  const present = participants.filter((p) => !blocked.includes(p.id) && now - (p.seen?.toMillis() || 0) < 95000);
  const focusing = present.filter((p) => live && p.status === 'Focusing');
  const requests = incoming.filter((r) => r.status === 'pending' && !blocked.includes(r.senderUid));
  const sent = outgoing.filter((r) => r.status === 'pending');

  const signal = async (to: string, kind: string, id = '') => {
    try {
      await setDoc(ref('studySignals/fr_' + uid + '_' + to), {
        by: uid,
        to,
        kind,
        handle: me.handle,
        room: id,
        at: stamp(),
      });
    } catch {
      throw Error('Could not send. Check your connection or wait 30 seconds between nudges.');
    }
  };

  const common = { me, clock, fail, run, friends: visibleFriends, signal };
  const active = clock?.started;
  const go = (t: string) => nav(t ? '/social?tab=' + t : '/social');
  const close = () => {
    if (q.has('requests') || q.has('blocked')) nav('/social', { replace: true });
    open('');
    warn('');
    say('');
    edit('');
  };

  useEffect(() => {
    if (!solo && uid) {
      saveLocalFriends(friends.filter((f) => f.status === 'accepted') as unknown as FriendRelation[]);
    }
  }, [friends, uid, solo]);

  useEffect(() => {
    if (
      mine &&
      clock !== undefined &&
      (mine.total !== (clock?.total || 0) ||
        mine.xp !== ((profile as any)?.lifetimeXP || 0) ||
        mine.handle !== me.handle)
    ) {
      publish(me, true).catch(fail);
    }
  }, [!!mine, clock?.total, (profile as any)?.lifetimeXP, me.handle]);

  useEffect(() => {
    if (panel !== 'invite' || !uid) return;
    getOrInitUserInvite(uid, me.handle, profile?.displayName)
      .then((r) => link(r.url))
      .catch(fail);
  }, [panel, uid]);

  useEffect(() => {
    let isAlive = true;
    show([]);
    wait(false);
    if (panel !== 'search' || term.replace(/^@/, '').trim().length < 2) return;
    wait(true);
    const timer = setTimeout(
      () =>
        searchPeople(term, uid)
          .then((list) => {
            if (isAlive) show(list);
          })
          .catch((e) => {
            if (isAlive) fail(e);
          })
          .finally(() => {
            if (isAlive) wait(false);
          }),
      300,
    );
    return () => {
      isAlive = false;
      clearTimeout(timer);
    };
  }, [term, panel, uid]);

  function remember(s: string) {
    const items = [s, ...recent.filter((i) => i !== s)].slice(0, 5);
    setRecent(items);
    localStorage.setItem('recent:' + uid, JSON.stringify(items));
  }

  // Personal metrics for sidebar profile card
  const localHabits = readLocalHabits();
  const localLogs = readLocalLogs();
  const myStreak = calculateGlobalHabitStreak(localHabits, localLogs).currentStreak;
  const myXP = Math.max(getStoredLifetimeXP(), Number((profile as any)?.lifetimeXP || mine?.xp || 0));
  const myLevel = calculateLevel(myXP);

  const feedback = (
    <>
      {issue && (
        <aside className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-orange-950/60 border border-orange-400/30 text-orange-200 text-xs" role="status">
          <span className="flex-1">{issue}</span>
          {!quota && (
            <button type="button" disabled={busy} onClick={reconnect} className="font-semibold text-amber-300 hover:underline cursor-pointer">
              Reconnect
            </button>
          )}
          <button aria-label="Dismiss notice" onClick={() => warn('')} className="text-orange-200/70 hover:text-white px-1 cursor-pointer">
            ×
          </button>
        </aside>
      )}
      {notice && (
        <p role="status" className="px-3.5 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-medium">
          {notice}
        </p>
      )}
      {busy && <p role="status" className="text-xs text-white/60 px-1">Saving…</p>}
    </>
  );

  const decide = (r: Row, yes: boolean) =>
    run(async () => {
      if (yes) await accept(r, me);
      else await updateDoc(ref('friend_requests/' + r.id), { status: 'rejected', updatedAt: stamp() });
      close();
    }, yes ? 'Connected' : 'Request declined');

  const pending = (r: Row) => (
    <div className="request-item" key={r.id}>
      <button className="inbox-row" onClick={() => viewProfile({ ...r, friendUid: r.senderUid, friendUsername: r.senderUsername })}>
        <Avatar name={r.senderUsername} />
        <span>
          @{r.senderUsername}
          <small>View profile</small>
        </span>
        <ChevronRight size={17} />
      </button>
      <div className="decisions">
        <button disabled={busy} className="primary" onClick={() => decide(r, true)}>Accept</button>
        <button disabled={busy} onClick={() => decide(r, false)}>Decline</button>
      </div>
    </div>
  );

  const incomingProfile = requests.find((r) => r.senderUid === selected?.friendUid);
  const validSignals = signals.filter((r) => !blocked.includes(r.by) && friends.some((f) => f.friendUid === r.by));
  const cardPad = density === 'compact' ? 'p-3.5' : 'p-4 sm:p-5';

  // Solo Focus Timer or Room View keeps the clean immersive Study shell
  if (solo || room) {
    return (
      <div className="study">
        {room && (
          <header>
            <button className="orb" aria-label="Back to rooms" onClick={() => go('rooms')}>
              <ArrowLeft />
            </button>
            <h1>Study room</h1>
          </header>
        )}
        {!panel && feedback}
        {localOnly && <p role="status">Device-only timer · No cloud history or XP</p>}
        {quota && !localOnly && (
          <button onClick={() => nav('/focus?local=1')}>Use a device-only timer · no cloud credit</button>
        )}
        {limited && (
          <p role="status">Classic rooms and rankings are unavailable. You can still focus on this device.</p>
        )}
        {limited && room ? (
          <button onClick={() => nav('/focus')}>Start a local timer</button>
        ) : (
          <>
            <Session
              deviceOwner={me.uid || 'guest'}
              key={(localOnly ? 'local' : room || 'solo') + me.uid}
              id={room}
              {...common}
              me={limited || localOnly ? { uid: '', handle: '' } : me}
            />
            {solo && uid && !limited && (
              <details onToggle={(e) => showSummary(e.currentTarget.open)}>
                <summary>My focus history</summary>
                {summary && <Summary {...common} />}
              </details>
            )}
            {solo && !limited && (
              <button onClick={() => go('rooms')}>
                Study with friends <ArrowRight />
              </button>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="connect2-page">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 space-y-5">
        {/* Top App Bar */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-white">Connect</h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {focusing.length > 0 ? `${focusing.length} Focusing` : `${visibleFriends.length} Circle`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => open('search')}
              aria-label="Search people"
              className="w-9 h-9 rounded-full connect2-card flex items-center justify-center text-white/80 hover:text-white hover:border-amber-400/40 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => open('requests')}
              aria-label="Friend requests"
              className="relative h-9 px-3 rounded-full connect2-card flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-white hover:border-amber-400/40 transition-colors cursor-pointer"
            >
              <UserRoundPlus className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">Requests</span>
              {requests.length > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-black text-[10px] font-black flex items-center justify-center">
                  {requests.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => open('new')}
              aria-label="Create or invite"
              className="h-9 px-3.5 rounded-full bg-gradient-to-r from-[#f5bb8d] to-[#e08a50] text-[#221206] text-xs font-extrabold flex items-center gap-1 hover:brightness-105 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>New</span>
            </button>
          </div>
        </header>

        {!panel && feedback}

        {/* Active Timer Banner */}
        {active && effectiveView !== 'library' && (
          <button
            type="button"
            onClick={() =>
              nav(
                clock?.subject === 'Live Library' && !clock?.room
                  ? '/social?tab=library'
                  : clock?.room
                    ? '/social?room=' + clock.room
                    : '/focus',
              )
            }
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl connect2-card-glow text-left hover:border-amber-300/50 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-300 shrink-0">
                <Radio className="w-4 h-4 animate-pulse" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Active Focus Timer</p>
                <p className="text-sm font-semibold text-white truncate">{clock?.subject || 'Focus Session'}</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />
          </button>
        )}

        {/* Main 2-Column Social Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Primary Social Stream */}
          <main className="lg:col-span-8 rounded-3xl connect2-card overflow-hidden min-w-0">
            {/* Live Circles & Stories Strip */}
            <section className="px-4 sm:px-5 py-4 border-b border-white/[0.08]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                  Live Circles
                </span>
                <button
                  type="button"
                  onClick={() => go('library')}
                  className="text-xs font-semibold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                >
                  Global Library →
                </button>
              </div>

              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {/* Global Library Live Story */}
                <button
                  type="button"
                  onClick={() => go('library')}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-16 group cursor-pointer"
                >
                  <div className="relative rounded-full connect2-ring-live">
                    <div className="w-12 h-12 rounded-full bg-[#131914] flex items-center justify-center text-emerald-300 font-black text-sm group-hover:scale-95 transition-transform">
                      <Radio className="w-5 h-5" />
                    </div>
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[9px] font-black bg-emerald-400 text-black leading-tight">
                      LIVE
                    </span>
                  </div>
                  <span className="text-[11px] text-white/75 text-center leading-tight truncate w-full">
                    Library
                  </span>
                </button>

                {/* Friends Circles */}
                {visibleFriends.map((f) => {
                  const isFocusing = focusing.some((p) => p.id === f.friendUid);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => viewProfile(f)}
                      className="flex flex-col items-center gap-1.5 shrink-0 w-16 group cursor-pointer"
                    >
                      <div className={`relative rounded-full ${isFocusing ? 'connect2-ring-focus' : 'connect2-ring-idle'}`}>
                        <div className="w-12 h-12 rounded-full bg-[#1a1514] flex items-center justify-center text-amber-100 font-bold text-sm group-hover:scale-95 transition-transform">
                          {(f.friendUsername || 'F').charAt(0).toUpperCase()}
                        </div>
                        {isFocusing && (
                          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[9px] font-black bg-amber-400 text-black leading-tight">
                            STUDY
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-white/70 text-center leading-tight truncate w-full">
                        @{f.friendUsername}
                      </span>
                    </button>
                  );
                })}

                {/* Add / Invite Circle */}
                <button
                  type="button"
                  onClick={() => open('invite')}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-16 group cursor-pointer"
                >
                  <div className="w-[53px] h-[53px] rounded-full border border-dashed border-white/25 bg-white/[0.03] flex items-center justify-center text-white/60 group-hover:text-amber-300 group-hover:border-amber-400/50 transition-colors">
                    <Plus className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] text-white/55 text-center leading-tight">
                    Invite
                  </span>
                </button>
              </div>
            </section>

            {/* Primary 4-Tab Social Navigation */}
            <nav className="flex items-center justify-between gap-2 px-3 sm:px-5 border-b border-white/[0.08] overflow-x-auto no-scrollbar" role="tablist">
              <div className="flex items-center gap-1 shrink-0">
                {[
                  { id: 'feed', label: 'Feed', icon: Sparkles, action: () => go('') },
                  { id: 'rooms', label: 'Live Rooms', icon: Radio, action: () => go('rooms') },
                  {
                    id: 'inbox',
                    label: 'Inbox',
                    icon: MessageCircle,
                    badge: validSignals.length + requests.length,
                    action: () => go('friends'),
                  },
                  { id: 'leagues', label: 'Leagues', icon: Trophy, action: () => go('rankings') },
                ].map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNavTab === item.id;
                  return (
                    <button
                      key={item.id}
                      role="tab"
                      aria-selected={isActive}
                      type="button"
                      onClick={item.action}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'border-amber-400 text-white'
                          : 'border-transparent text-white/55 hover:text-white/85'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                      {item.badge ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black leading-none">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {activeNavTab === 'feed' && (
                <div className="hidden sm:flex items-center gap-1 bg-white/[0.04] p-0.5 rounded-full border border-white/[0.06] shrink-0">
                  <button
                    type="button"
                    aria-label="Rich cards"
                    onClick={() => switchDensity('rich')}
                    className={`p-1.5 rounded-full cursor-pointer transition-colors ${density === 'rich' ? 'bg-amber-400/20 text-amber-300' : 'text-white/45 hover:text-white'}`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Compact cards"
                    onClick={() => switchDensity('compact')}
                    className={`p-1.5 rounded-full cursor-pointer transition-colors ${density === 'compact' ? 'bg-amber-400/20 text-amber-300' : 'text-white/45 hover:text-white'}`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </nav>

            {/* Tab Body */}
            <div className="p-4 sm:p-5 space-y-4">
              {/* FEED TAB */}
              {activeNavTab === 'feed' && (
                <div className="space-y-4">
                  {/* Live Room Spotlight */}
                  {recentRoom && live && (
                    <article className={`${cardPad} rounded-2xl connect2-card-glow space-y-3`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          LIVE STUDY ROOM
                        </span>
                        <span className="text-xs text-white/60">{present.length} online</span>
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-white">{recentRoom.title}</h2>
                        <p className="text-xs text-white/65 mt-0.5">
                          {focusing.length > 0 ? `${focusing.length} focusing right now` : 'Join the round to earn +1 Focus XP/min'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => nav('/social?room=' + recentRoom.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#f5bb8d] to-[#e08a50] text-[#221206] text-xs font-extrabold cursor-pointer"
                      >
                        <span>Rejoin Room</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </article>
                  )}

                  {/* Incoming Friend Nudges / Activity Signals */}
                  {validSignals.map((s) => (
                    <article key={s.id} className={`${cardPad} rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-3`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={s.handle} />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">@{s.handle}</p>
                            <p className="text-xs text-amber-300">{s.kind}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Dismiss"
                          onClick={() => run(() => deleteDoc(ref('studySignals/' + s.id)))}
                          className="p-1.5 rounded-full hover:bg-white/10 text-white/50 hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      {s.room && (
                        <button
                          type="button"
                          onClick={() => nav('/social?room=' + s.room)}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-semibold cursor-pointer"
                        >
                          Join Room →
                        </button>
                      )}
                    </article>
                  ))}

                  {/* Friend Quick-Pulse Feed Cards */}
                  {visibleFriends.length > 0 ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-0.5">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-white/50">
                          Your Accountability Circle
                        </h2>
                        <button
                          type="button"
                          onClick={() => open('search')}
                          className="text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                        >
                          + Find people
                        </button>
                      </div>
                      {visibleFriends.map((f) => {
                        const isFocusing = focusing.some((p) => p.id === f.friendUid);
                        return (
                          <article key={f.id} className={`${cardPad} rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-3`}>
                            <div className="flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => viewProfile(f)}
                                className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                              >
                                <Avatar name={f.friendUsername} />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-bold text-white truncate">@{f.friendUsername}</span>
                                    {isFocusing && (
                                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                        Focusing now
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-white/55 truncate mt-0.5">
                                    <Preview uid={uid} peer={f.friendUid} label="Connected · Tap to view stats" />
                                  </p>
                                </div>
                              </button>
                              <button
                                type="button"
                                aria-label="View profile"
                                onClick={() => viewProfile(f)}
                                className="text-white/40 hover:text-white cursor-pointer"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>
                            {density === 'rich' && (
                              <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06] flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => run(() => signal(f.friendUid, 'Cheering you on 🔥'), 'Sent 🔥 to @' + f.friendUsername)}
                                  className="px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/10 hover:border-amber-400/40 text-xs font-medium text-white/85 cursor-pointer"
                                >
                                  🔥 Cheer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    pick(f);
                                    open('dm');
                                  }}
                                  className="px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/10 hover:border-white/25 text-xs font-medium text-white/85 cursor-pointer"
                                >
                                  Message
                                </button>
                                <button
                                  type="button"
                                  onClick={() => go('challenges')}
                                  className="ml-auto text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                                >
                                  Battle →
                                </button>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl bg-white/[0.03] border border-dashed border-white/15 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300 mx-auto">
                        <Users className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white">Build your accountability circle</h3>
                        <p className="text-xs text-white/60 mt-1 max-w-xs mx-auto">
                          Add friends by @username or share your invite link to see live focus status, cheer streaks, and race in Focus Battles.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => open('search')}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#f5bb8d] to-[#e08a50] text-[#221206] text-xs font-extrabold cursor-pointer"
                        >
                          Find Friends
                        </button>
                        <button
                          type="button"
                          onClick={() => open('invite')}
                          className="px-4 py-2 rounded-xl bg-white/[0.06] border border-white/15 text-white text-xs font-semibold cursor-pointer"
                        >
                          Share Invite Link
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Active Habit Sprints in Feed */}
                  <section className="space-y-2.5 pt-2">
                    <div className="flex items-center justify-between px-0.5">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-white/50">
                        Habit Sprints
                      </h2>
                      <button
                        type="button"
                        onClick={() => go('challenges')}
                        className="text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                      >
                        See battles →
                      </button>
                    </div>
                    <div className={`grid gap-3 ${density === 'rich' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                      {challenges.slice(0, 2).map((c) => {
                        const progress = calculateChallengeProgressFromHabits(c, readLocalHabits(), readLocalLogs());
                        const joinedSprint = !!c.participants?.[uid];
                        return (
                          <article key={c.id} className={`${cardPad} rounded-2xl bg-white/[0.03] border border-white/[0.08] flex flex-col justify-between gap-3`}>
                            <div>
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                                <Flame className="w-3 h-3" />
                                Sprint
                              </span>
                              <h3 className="text-sm font-bold text-white">{c.title}</h3>
                              {density === 'rich' && (
                                <p className="text-xs text-white/55 mt-1 leading-relaxed">{c.description}</p>
                              )}
                            </div>
                            {joinedSprint ? (
                              <div className="space-y-1.5">
                                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                                    style={{ width: `${Math.min(100, progress.percent)}%` }}
                                  />
                                </div>
                                <p className="text-[11px] text-white/60">
                                  {progress.progressCount} / {c.targetCompletions} days
                                </p>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  run(async () => {
                                    await joinChallenge(c.id, uid, me.handle);
                                    setChallenges(getLocalChallenges());
                                  })
                                }
                                className="w-full py-2 rounded-xl bg-white/[0.06] border border-white/10 hover:border-amber-400/40 text-xs font-semibold text-white cursor-pointer"
                              >
                                Start Sprint
                              </button>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </section>

                  {/* Active Study Groups Preview */}
                  <div className="pt-2 study connect2-embed">
                    <Library compact key={uid} {...common} blocked={blocked} />
                  </div>
                </div>
              )}

              {/* LIVE ROOMS TAB */}
              {activeNavTab === 'rooms' && (
                <div className="space-y-4">
                  <div className="flex gap-1.5 bg-white/[0.04] p-1 rounded-2xl border border-white/[0.08] w-fit">
                    <button
                      type="button"
                      onClick={() => go('rooms')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        effectiveView !== 'library' ? 'bg-amber-400 text-black' : 'text-white/65 hover:text-white'
                      }`}
                    >
                      Groups &amp; Rooms
                    </button>
                    <button
                      type="button"
                      onClick={() => go('library')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        effectiveView === 'library' ? 'bg-emerald-400 text-black' : 'text-white/65 hover:text-white'
                      }`}
                    >
                      ● Global Library
                    </button>
                  </div>

                  <div className="study connect2-embed">
                    {effectiveView === 'library' ? (
                      <PublicLibrary key={uid + String(limited || quota)} {...common} backup={limited || quota} blocked={blocked} />
                    ) : (
                      <div className="space-y-4">
                        <Library creating={q.get('new') === '1'} key={uid} {...common} blocked={blocked} />
                        {limited && <button onClick={() => nav('/focus')}>Open solo focus</button>}
                        {!limited && (
                          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold uppercase tracking-wider text-white/60">
                                Classic Study Rooms
                              </span>
                              <button
                                type="button"
                                onClick={() => showClassic((v) => !v)}
                                className="text-xs font-semibold text-amber-300 cursor-pointer"
                              >
                                {classic ? 'Hide' : 'Browse / Create'}
                              </button>
                            </div>
                            {classic && <RoomList {...common} />}
                          </div>
                        )}
                        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4">
                          <MeetJoin />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* INBOX / DMS TAB */}
              {activeNavTab === 'inbox' && (
                <div className="space-y-4">
                  {visibleFriends.length > 0 ? (
                    <div className="space-y-2">
                      {visibleFriends.map((f) => {
                        const isFocusing = focusing.some((p) => p.id === f.friendUid);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              pick(f);
                              open('dm');
                            }}
                            className={`w-full text-left ${cardPad} rounded-2xl bg-white/[0.03] border border-white/[0.08] hover:border-amber-400/40 transition-colors flex items-center justify-between gap-3 cursor-pointer`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative shrink-0">
                                <Avatar name={f.friendUsername} />
                                {isFocusing && (
                                  <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#121216]" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-white truncate">@{f.friendUsername}</p>
                                <p className="text-xs text-white/55 truncate mt-0.5">
                                  <Preview uid={uid} peer={f.friendUid} label={isFocusing ? 'Studying now' : 'Start a conversation'} />
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl bg-white/[0.03] border border-dashed border-white/15 text-center space-y-2">
                      <p className="text-sm font-semibold text-white">No conversations yet</p>
                      <p className="text-xs text-white/55">Find friends by @username to message them and share streaks.</p>
                      <button
                        type="button"
                        onClick={() => open('search')}
                        className="mt-2 px-4 py-2 rounded-xl bg-amber-400 text-black text-xs font-bold cursor-pointer"
                      >
                        Find Friends
                      </button>
                    </div>
                  )}

                  {/* Quick Study Tools Card */}
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-3 study connect2-embed">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-white/55">
                        Study Tools
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTools((v) => !v)}
                        className="text-xs font-semibold text-amber-300 cursor-pointer"
                      >
                        {showTools ? 'Hide' : 'Expand'}
                      </button>
                    </div>
                    {showTools && (
                      <div className="space-y-3">
                        <MeetJoin />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button type="button" onClick={() => nav('/focus?video=1')}>
                            Study with me · YouTube
                          </button>
                          <button type="button" onClick={() => go('rankings')}>
                            Compare XP &amp; Rankings
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => showSummary((v) => !v)}
                          className="w-full"
                        >
                          {summary ? 'Hide focus history' : 'My focus history'}
                        </button>
                        {summary && <Summary {...common} />}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* LEAGUES & BATTLES TAB */}
              {activeNavTab === 'leagues' && (
                <div className="space-y-4">
                  <div className="flex gap-1.5 bg-white/[0.04] p-1 rounded-2xl border border-white/[0.08] w-fit">
                    <button
                      type="button"
                      onClick={() => go('rankings')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        effectiveView === 'rankings' ? 'bg-amber-400 text-black' : 'text-white/65 hover:text-white'
                      }`}
                    >
                      Standings
                    </button>
                    <button
                      type="button"
                      onClick={() => go('challenges')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        effectiveView === 'challenges' ? 'bg-amber-400 text-black' : 'text-white/65 hover:text-white'
                      }`}
                    >
                      Focus Battles &amp; Sprints
                    </button>
                  </div>

                  <div className="study connect2-embed">
                    {effectiveView === 'rankings' ? (
                      limited ? (
                        <button onClick={() => nav('/focus')}>Open solo focus</button>
                      ) : (
                        <Board {...common} friends={visibleFriends} blocked={blocked} />
                      )
                    ) : (
                      <div className="space-y-4">
                        {!limited && <RoomList key="battle" {...common} challenge />}
                        <h2 className="text-sm font-bold uppercase tracking-wider text-white/60 pt-2">
                          Habit Sprints
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {challenges.map((c) => {
                            const progress = calculateChallengeProgressFromHabits(c, readLocalHabits(), readLocalLogs());
                            return (
                              <section key={c.id} className="panel space-y-2.5">
                                <h3 className="text-sm font-bold text-white">{c.title}</h3>
                                <p className="text-xs text-white/60">{c.description}</p>
                                {c.participants?.[uid] ? (
                                  <>
                                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                                        style={{ width: `${Math.min(100, progress.percent)}%` }}
                                      />
                                    </div>
                                    <small className="text-xs text-white/60">
                                      {progress.progressCount} of {c.targetCompletions} days · On this device
                                    </small>
                                  </>
                                ) : (
                                  <button
                                    onClick={() =>
                                      run(async () => {
                                        await joinChallenge(c.id, uid, me.handle);
                                        setChallenges(getLocalChallenges());
                                      })
                                    }
                                  >
                                    Start personal sprint
                                  </button>
                                )}
                              </section>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </main>

          {/* Desktop Right Social Sidebar */}
          <aside className="hidden lg:flex lg:col-span-4 flex-col gap-4 sticky top-4">
            {/* Your Profile Card */}
            <section className="rounded-3xl connect2-card p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#f5bb8d] to-[#c96e35] text-[#221206] flex items-center justify-center font-black text-lg shrink-0">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-white truncate">{displayName}</p>
                  <p className="text-xs text-white/55 truncate">
                    @{me.handle || 'handle'} · Lv.{myLevel.level}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06]">
                  <p className="text-sm font-black text-white tabular-nums">{myStreak}d</p>
                  <p className="text-[11px] text-white/50">Streak</p>
                </div>
                <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06]">
                  <p className="text-sm font-black text-amber-300 tabular-nums">{myXP}</p>
                  <p className="text-[11px] text-white/50">XP</p>
                </div>
                <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06]">
                  <p className="text-sm font-black text-white tabular-nums">{visibleFriends.length}</p>
                  <p className="text-[11px] text-white/50">Friends</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShareOpen(true)}
                className="w-full py-2.5 rounded-2xl bg-white/[0.06] border border-white/10 hover:border-amber-400/40 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-amber-300" />
                <span>Share Story Card (PNG)</span>
              </button>
            </section>

            {/* Requests Card */}
            <section className="rounded-3xl connect2-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/55">Requests</h3>
                <button
                  type="button"
                  onClick={() => open('requests')}
                  className="text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  Open
                </button>
              </div>
              <p className="text-xs text-white/65">
                {requests.length > 0
                  ? `${requests.length} incoming request${requests.length > 1 ? 's' : ''}`
                  : sent.length > 0
                    ? `${sent.length} outgoing pending`
                    : 'No pending requests right now.'}
              </p>
            </section>

            {/* Focus Battle CTA Card */}
            <section className="rounded-3xl connect2-card-glow p-5 space-y-2.5">
              <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Zap className="w-3.5 h-3.5" />
                <span>Focus Battle</span>
              </div>
              <h3 className="text-sm font-bold text-white leading-snug">
                Challenge a friend to a timed sprint
              </h3>
              <p className="text-xs text-white/65 leading-relaxed">
                Share one room link on WhatsApp or Telegram. First to finish wins the trophy &amp; XP.
              </p>
              <button
                type="button"
                onClick={() => go('challenges')}
                className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#f5bb8d] to-[#e08a50] text-[#221206] text-xs font-extrabold cursor-pointer"
              >
                Create Battle Link →
              </button>
            </section>
          </aside>
        </div>
      </div>

      {/* Share Story Card Modal */}
      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        username={me.handle || 'streakloop'}
        cardType="streak"
        metricValue={`${myStreak}d`}
      />

      {/* Inner Drawers & Threads (all existing flows preserved!) */}
      {panel === 'dm' && selected && visibleFriends.some((f) => f.friendUid === selected.friendUid) && (
        <Direct uid={uid} peer={selected} back={close} profile={() => open('friend')} />
      )}
      {panel === 'blocked' && (
        <Drawer name="Blocked accounts" close={close}>
          {feedback}
          {!blocks.length && <p>No blocked accounts</p>}
          {blocks.map((b) => (
            <div className="row" key={b.id}>
              <span>@{b.handle}</span>
              <button onClick={() => run(() => deleteDoc(ref('users/' + uid + '/blocked/' + b.id)))}>
                Unblock
              </button>
            </div>
          ))}
        </Drawer>
      )}
      {panel === 'new' && (
        <Drawer name="New" close={close}>
          <button onClick={() => open('search')}>Find people</button>
          <button onClick={() => { close(); nav('/social?tab=rooms&new=1'); }}>New group</button>
          <button onClick={() => open('invite')}>Invite friends</button>
          <button onClick={() => nav('/meet')}>Google Meet</button>
          <button onClick={() => nav('/focus')}>Study solo</button>
        </Drawer>
      )}
      {panel === 'requests' && (
        <Drawer name="Requests" close={close}>
          {feedback}
          {!requests.length && !sent.length && <p>No pending requests</p>}
          {requests.map(pending)}
          {sent.map((r) => (
            <div className="row" key={r.id}>
              <span>
                @{r.receiverUsername}
                <small>Request sent</small>
              </span>
              <button onClick={() => run(() => deleteDoc(ref('friend_requests/' + r.id)))}>
                Cancel
              </button>
            </div>
          ))}
          <button onClick={() => nav('/settings')}>Notification settings</button>
        </Drawer>
      )}
      {panel === 'search' && (
        <Drawer name="Find friends" close={close}>
          <input
            aria-label="Username"
            placeholder="Search by @username"
            value={term}
            onChange={(e) => {
              edit(e.target.value);
              warn('');
            }}
            autoCapitalize="none"
            spellCheck={false}
          />
          {feedback}
          {!term && 'BarcodeDetector' in window && (
            <label>
              Scan a STREAKLOOP QR image
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  run(async () => {
                    const bitmap = await createImageBitmap(file);
                    const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
                    const codes = await detector.detect(bitmap).finally(() => bitmap.close());
                    const parsedUrl = new URL(codes[0]?.rawValue || 'about:blank');
                    if (parsedUrl.origin !== location.origin || parsedUrl.pathname !== '/social')
                      throw Error('Select a STREAKLOOP invite from this site.');
                    const roomId = parsedUrl.searchParams.get('room');
                    if (roomId && codeValid(roomId)) {
                      close();
                      nav('/social?room=' + roomId);
                      return;
                    }
                    const name = parsedUrl.searchParams.get('find') || '';
                    if (!/^[a-z0-9_]{3,20}$/.test(name)) throw Error('Invalid STREAKLOOP invite.');
                    edit(name);
                  });
                }}
              />
            </label>
          )}
          {!term && recent.length > 0 && (
            <>
              <small>RECENT</small>
              {recent.map((r) => (
                <button key={r} onClick={() => edit(r)}>@{r}</button>
              ))}
            </>
          )}
          {searching ? (
            <p>Searching…</p>
          ) : (
            !matches.length && !issue && (
              <p>{term.length < 2 ? 'Enter at least two characters.' : 'No matching handles.'}</p>
            )
          )}
          {matches
            .filter((m) => !blocked.includes(m.uid))
            .map((m) => {
              const req = requests.find((r) => r.senderUid === m.uid);
              const label = friends.some((f) => f.friendUid === m.uid)
                ? 'Connected'
                : sent.some((r) => r.receiverUid === m.uid)
                  ? 'Sent'
                  : 'Add';
              return req ? (
                pending(req)
              ) : (
                <div className="row" key={m.uid}>
                  <Avatar name={m.username} />
                  <span>@{m.username}</span>
                  <button
                    className="primary"
                    disabled={busy || label !== 'Add'}
                    onClick={() =>
                      run(async () => {
                        await requestFriend(me, { uid: m.uid, handle: m.normalizedUsername });
                        remember(m.normalizedUsername);
                      }, 'Request sent')
                    }
                  >
                    {label}
                  </button>
                  <button
                    aria-label="More options"
                    onClick={() => {
                      pick({ id: m.uid, friendUid: m.uid, friendUsername: m.username });
                      open('friend');
                    }}
                  >
                    <Ellipsis />
                  </button>
                </div>
              );
            })}
        </Drawer>
      )}
      {panel === 'invite' && (
        <Drawer name="Invite friends" close={close}>
          {feedback}
          <p>Share your STREAKLOOP profile · @{me.handle}</p>
          <Share url={location.origin + '/social?find=' + me.handle} run={run} />
          {invite && (
            <button onClick={() => run(() => navigator.clipboard.writeText(invite), 'Referral copied')}>
              Copy referral link
            </button>
          )}
        </Drawer>
      )}
      {panel === 'friend' && selected && (
        <Drawer name={'@' + selected.friendUsername} close={close}>
          <div className="person">
            <Avatar name={selected.friendUsername} />
            <strong>@{selected.friendUsername}</strong>
            <small>{incomingProfile ? 'Wants to connect with you' : 'Friend'}</small>
          </div>
          {incomingProfile && (
            <div className="decisions">
              <button className="primary" onClick={() => decide(incomingProfile, true)}>Accept</button>
              <button onClick={() => decide(incomingProfile, false)}>Decline</button>
            </div>
          )}
          {visibleFriends.some((f) => f.friendUid === selected.friendUid) && (
            <button className="primary" onClick={() => open('dm')}>Message</button>
          )}
          {friendStats === null && <small>No public study stats</small>}
          {friendStats && (
            <section className="library">
              <h2>{displayTime(friendStats.total)} focused</h2>
              <p>{friendStats.xp} XP · Lifetime</p>
              <small>Join the same library to share habit streaks.</small>
            </section>
          )}
          {feedback}
          {friends.some((f) => f.friendUid === selected.friendUid) && (
            <>
              <button
                className="primary"
                onClick={() => {
                  close();
                  go('rooms');
                }}
              >
                Study together
              </button>
              <details>
                <summary>More options</summary>
                {['Cheering you on', 'Ready to study?', 'Daily check-in'].map((kind) => (
                  <button
                    key={kind}
                    onClick={() => run(() => signal(selected.friendUid, kind), 'Sent to your friend')}
                  >
                    {kind}
                  </button>
                ))}
                <button
                  onClick={() => {
                    const key = 'partner:' + uid;
                    if (localStorage.getItem(key) === selected.friendUid) localStorage.removeItem(key);
                    else localStorage.setItem(key, selected.friendUid);
                    close();
                  }}
                >
                  {localStorage.getItem('partner:' + uid) === selected.friendUid
                    ? 'Unpin partner'
                    : 'Pin as accountability partner'}
                </button>
                <button
                  onClick={() =>
                    run(async () => {
                      await disconnect(uid, selected.friendUid);
                      close();
                    })
                  }
                >
                  Remove friend
                </button>
              </details>
            </>
          )}
          <button
            onClick={() =>
              run(async () => {
                await setDoc(ref('users/' + uid + '/blocked/' + selected.friendUid), {
                  handle: selected.friendUsername,
                });
                if (incomingProfile)
                  await updateDoc(ref('friend_requests/' + incomingProfile.id), {
                    status: 'rejected',
                    updatedAt: stamp(),
                  });
                else await disconnect(uid, selected.friendUid);
                close();
              }, 'Blocked new requests')
            }
          >
            Block requests and hide
          </button>
          <button
            onClick={() =>
              run(async () => {
                const reason = prompt('What happened?')?.trim();
                if (reason) {
                  await addDoc(collection(db, 'studyReports'), {
                    target: selected.friendUid,
                    by: uid,
                    at: stamp(),
                    reason: reason.slice(0, 300),
                  });
                  say('Report saved');
                }
              })
            }
          >
            <Flag />
            Report
          </button>
        </Drawer>
      )}
    </div>
  );
}
