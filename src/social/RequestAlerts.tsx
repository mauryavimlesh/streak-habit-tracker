import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import { useNavigate } from 'react-router';
import { Bell, ChevronRight, Eye, Shield, UserCheck, UserX } from 'lucide-react';

const pref = (uid: string) => 'request-alert:' + uid;
const enabled = (uid: string) =>
  !!uid &&
  localStorage.getItem(pref(uid)) === 'on' &&
  'Notification' in window &&
  Notification.permission === 'granted';

function SwitchPill({
  checked,
  disabled = false,
  onClick,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        checked ? 'bg-gradient-to-r from-[#f5bb8d] to-[#e08a50]' : 'bg-white/15'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function Permissions({ uid }: { uid: string }) {
  const nav = useNavigate();
  const [on, set] = useState(enabled(uid));
  const [error, warn] = useState('');
  const [visible, show] = useState(localStorage.getItem('desk:' + uid) !== 'off');
  const [stats, share] = useState(localStorage.getItem('stats:' + uid) === 'on');

  const permStatus =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  async function toggle() {
    try {
      if (!on) {
        if (!('Notification' in window)) {
          return warn('Browser alerts unavailable. Check Requests in Connect.');
        }
        if ((await Notification.requestPermission()) !== 'granted') {
          return warn('Allow notifications in your browser site settings.');
        }
      }
      localStorage.setItem(pref(uid), on ? 'off' : 'on');
      set(!on);
      warn('');
      window.dispatchEvent(new Event('connect-pref'));
    } catch {
      warn('Alerts unavailable on this device.');
    }
  }

  const toggleStatus = () => {
    const next = !visible;
    show(next);
    localStorage.setItem('desk:' + uid, next ? 'on' : 'off');
  };

  const toggleStats = () => {
    if (!visible) return;
    const next = !stats;
    share(next);
    localStorage.setItem('stats:' + uid, next ? 'on' : 'off');
  };

  return (
    <div className="space-y-4">
      {/* Permissions Card */}
      <section className="rounded-3xl bg-[#141418]/95 border border-white/[0.08] p-5 space-y-4 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white leading-tight">Notifications &amp; Permissions</h2>
              <p className="text-[11px] text-white/50">Control device alerts &amp; friend pings</p>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
              permStatus === 'granted' && on
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                : permStatus === 'denied'
                  ? 'bg-red-500/15 border-red-400/30 text-red-300'
                  : 'bg-white/5 border-white/10 text-white/60'
            }`}
          >
            {permStatus === 'granted' && on ? 'Active' : permStatus === 'denied' ? 'Blocked' : 'Off'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white">Friend request alerts</p>
            <p className="text-[11px] text-white/50 mt-0.5">
              Notify on this device while STREAKLOOP is running
            </p>
          </div>
          <SwitchPill checked={on} onClick={toggle} label="Friend request alerts" />
        </div>

        {error && (
          <p role="status" className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/20 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => nav('/social?requests=1')}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-amber-300" />
            Review friend requests
          </span>
          <ChevronRight className="w-4 h-4 text-white/40" />
        </button>
      </section>

      {/* Group Privacy Card */}
      <section className="rounded-3xl bg-[#141418]/95 border border-white/[0.08] p-5 space-y-4 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white leading-tight">Privacy &amp; Visibility</h2>
            <p className="text-[11px] text-white/50">Only accepted friends can message you</p>
          </div>
        </div>

        <div className="space-y-3.5 pt-1">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-white/50" />
                Show study status
              </p>
              <p className="text-[11px] text-white/50 mt-0.5">Let group members see when you are focusing</p>
            </div>
            <SwitchPill checked={visible} onClick={toggleStatus} label="Show study status" />
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
            <div className="min-w-0">
              <p className={`text-xs font-semibold ${visible ? 'text-white' : 'text-white/45'}`}>
                Share focus time &amp; streak
              </p>
              <p className="text-[11px] text-white/50 mt-0.5">
                Display stats on study rooms &amp; leagues
              </p>
            </div>
            <SwitchPill
              checked={visible && stats}
              disabled={!visible}
              onClick={toggleStats}
              label="Share time and streak"
            />
          </div>
        </div>

        <p className="text-[11px] text-white/45">
          Applies the next time you open a group on this device.
        </p>

        <button
          type="button"
          onClick={() => nav('/social?blocked=1')}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <UserX className="w-4 h-4 text-rose-300" />
            Blocked accounts
          </span>
          <ChevronRight className="w-4 h-4 text-white/40" />
        </button>
      </section>
    </div>
  );
}

export function RequestAlerts() {
  const { user, authState } = useAuth();
  const uid = authState === 'authenticated' ? user?.uid : '';
  const [rev, bump] = useState(0);
  useEffect(() => {
    const refresh = () => bump((n) => n + 1);
    const storage = (e: StorageEvent) => {
      if (uid && e.key === pref(uid)) refresh();
    };
    addEventListener('storage', storage);
    addEventListener('connect-pref', refresh);
    return () => {
      removeEventListener('storage', storage);
      removeEventListener('connect-pref', refresh);
    };
  }, [uid]);
  useEffect(() => {
    if (!uid || !enabled(uid)) return;
    let live = true;
    const stop = onSnapshot(
      query(
        collection(db, 'friend_requests'),
        where('receiverUid', '==', uid),
        where('status', '==', 'pending'),
      ),
      { includeMetadataChanges: true },
      (snap) => {
        if (!live || snap.metadata.fromCache || auth.currentUser?.uid !== uid || !enabled(uid)) return;
        const key = 'notified:' + uid;
        const latest = Math.max(0, ...snap.docs.map((d) => d.data().createdAt?.toMillis?.() || 0));
        if (latest <= Number(localStorage.getItem(key) || 0)) return;
        const options = {
          tag: 'connect-request',
          body: 'Tap to review your friend requests.',
          data: { type: 'connect-request' },
        };
        void (async () => {
          const sw = await navigator.serviceWorker?.getRegistration();
          if (!live || !enabled(uid) || auth.currentUser?.uid !== uid) return;
          if (sw?.active) await sw.showNotification('STREAKLOOP · New request', options);
          else {
            const n = new Notification('STREAKLOOP · New request', options);
            n.onclick = () => {
              window.focus();
              location.assign('/social?requests=1');
            };
          }
          localStorage.setItem(key, String(latest));
        })().catch(() => {});
      },
      () => {},
    );
    return () => {
      live = false;
      stop();
    };
  }, [uid, rev]);
  return null;
}
