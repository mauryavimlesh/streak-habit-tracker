import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router';
import { addDoc, collection, deleteDoc, setDoc, updateDoc, where } from 'firebase/firestore';
import {
  Timer,
  ArrowRight,
  ArrowLeft,
  Check,
  Ellipsis,
  Plus,
  Search,
  X,
  Flag,
  ChevronRight,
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
import { getOrInitUserInvite } from '../lib/inviteService';
import { accept, requestFriend, disconnect, publish, ref, stamp } from '../social/cloud';
import { codeValid, displayTime } from '../social/core';
import { Avatar, Drawer, Run, Row, Share, useRows, useRecord } from '../social/ui';
import { RoomList, Session } from '../social/Focus';
import { Board, Summary } from '../social/Board';
import '../social/style.css';

export default function Social() {
  const { user, profile } = useAuth();
  const me = { uid: user?.uid || '', handle: profile?.userName || '' };
  const nav = useNavigate();
  const [q] = useSearchParams();
  const solo = useLocation().pathname === '/focus';
  const code = q.get('room') || '';
  const room = codeValid(code) ? code : '';
  const tab = room ? 'rooms' : q.get('tab') || 'friends';
  const [panel, open] = useState(q.has('find') ? 'search' : '');
  const [term, edit] = useState(q.get('find') || '');
  const [selected, pick] = useState<Row | null>(null);
  const [matches, show] = useState<PublicUserProfile[]>([]);
  const [searching, wait] = useState(false);
  const [busy, work] = useState(false);
  const [notice, say] = useState('');
  const [issue, warn] = useState('');
  const [invite, link] = useState('');
  const [challenges, setChallenges] = useState(getLocalChallenges);
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('recent:' + me.uid) || '[]');
    } catch {
      return [];
    }
  });
  const fail = (e: any) => {
    if (e?.name === 'AbortError') return;
    warn(
      e?.code === 'permission-denied'
        ? 'Cloud access denied. Check your account and the deployed Firestore rules.'
        : e?.code
          ? 'Could not sync. Check your connection and retry.'
          : e?.message || 'Please try again.',
    );
  };
  const run: Run = async (fn, success) => {
    if (busy) return;
    work(true);
    warn('');
    say('');
    try {
      await fn();
      if (success) say(success);
    } catch (e) {
      fail(e);
    } finally {
      work(false);
    }
  };
  const uid = me.uid;
  const [limited, setLimited] = useState(false);
  const cloudError = (error: any) => {
    if (error.code === 'permission-denied') setLimited(true);
    else fail(error);
  };
  const clock = useRecord(uid ? 'focusClocks/' + uid : '', cloudError);
  const mine = useRecord(uid ? 'focusScores/' + uid : '', cloudError);
  const friends = useRows(uid && !solo ? 'friends' : '', fail, where('userId', '==', uid));
  const incoming = useRows(uid && !solo ? 'friend_requests' : '', fail, where('receiverUid', '==', uid));
  const outgoing = useRows(uid && !solo ? 'friend_requests' : '', fail, where('senderUid', '==', uid));
  const signals = useRows(uid && !solo ? 'studySignals' : '', cloudError, where('to', '==', uid));
  const blocks = useRows(uid && !solo ? 'users/' + uid + '/blocked' : '', fail);
  const blocked = blocks.map((b) => b.id);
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
  const common = { me, clock, fail, run, friends, signal };
  const active = clock?.started;
  const go = (t: string) => nav('/social?tab=' + t);
  const close = () => {
    open('');
    warn('');
    say('');
    edit('');
  };
  useEffect(() => {
    if (!solo && uid)
      saveLocalFriends(friends.filter((f) => f.status === 'accepted') as unknown as FriendRelation[]);
  }, [friends, uid, solo]);
  useEffect(() => {
    if (
      mine &&
      clock !== undefined &&
      (mine.total !== (clock?.total || 0) ||
        mine.xp !== ((profile as any)?.lifetimeXP || 0) ||
        mine.handle !== me.handle)
    )
      publish(me, true).catch(fail);
  }, [!!mine, clock?.total, (profile as any)?.lifetimeXP, me.handle]);
  useEffect(() => {
    if (panel !== 'invite' || !uid) return;
    getOrInitUserInvite(uid, me.handle, profile?.displayName)
      .then((r) => link(r.url))
      .catch(fail);
  }, [panel, uid]);
  useEffect(() => {
    let live = true;
    show([]);
    wait(false);
    if (panel !== 'search' || term.replace(/^@/, '').trim().length < 2) return;
    wait(true);
    const timer = setTimeout(
      () =>
        searchPeople(term, uid)
          .then((list) => {
            if (live) show(list);
          })
          .catch((e) => {
            if (live) fail(e);
          })
          .finally(() => {
            if (live) wait(false);
          }),
      300,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [term, panel, uid]);
  function remember(s: string) {
    const items = [s, ...recent.filter((i) => i !== s)].slice(0, 5);
    setRecent(items);
    localStorage.setItem('recent:' + uid, JSON.stringify(items));
  }
  const feedback = (
    <>
      {issue && (
        <button className="alert" role="alert" onClick={() => warn('')}>
          {issue} ×
        </button>
      )}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {busy && <p role="status">Saving…</p>}
    </>
  );
  const pending = (r: Row) => (
    <div className="row" key={r.id}>
      <Avatar name={r.senderUsername} />
      <span>
        @{r.senderUsername}
        <small>Wants to connect</small>
      </span>
      <button
        aria-label="Decline"
        onClick={() =>
          run(() =>
            updateDoc(ref('friend_requests/' + r.id), { status: 'rejected', updatedAt: stamp() }),
          )
        }
      >
        <X />
      </button>
      <button
        className="primary"
        aria-label="Accept"
        onClick={() => run(() => accept(r, me), 'Connected')}
      >
        <Check />
      </button>
    </div>
  );
  return (
    <div className="study">
      <header>
        {room && (
          <button className="orb" aria-label="Back to rooms" onClick={() => go('rooms')}>
            <ArrowLeft />
          </button>
        )}
        <h1>{solo ? 'Focus' : room ? 'Study room' : 'Social'}</h1>
        {!room && !solo && (
          <>
            <button aria-label="Search people" className="orb" onClick={() => open('search')}>
              <Search />
            </button>
            <button aria-label="Invite friends" className="primary orb" onClick={() => open('invite')}>
              <Plus />
            </button>
          </>
        )}
      </header>
      {!panel && feedback}
      {limited && (
        <p role="status">Shared rooms and rankings are unavailable. You can still focus on this device.</p>
      )}
      {limited && room ? <button onClick={() => nav('/focus')}>Start a local timer</button> : solo || room ? (
        <>
          <Session key={room || 'solo'} id={room} {...common} me={limited ? {uid:'',handle:''} : me} />
          {solo && uid && !limited && <Summary {...common} />}
          {solo && !limited && (
            <button onClick={() => go('rooms')}>
              Study with friends <ArrowRight />
            </button>
          )}
        </>
      ) : (
        <>
          <nav className="sections">
            {['Friends', 'Rooms', 'Rankings', 'Challenges'].map((t) => (
              <button key={t} aria-pressed={t.toLowerCase() === tab} onClick={() => go(t.toLowerCase())}>
                {t}
                {t === 'Friends' && requests.length > 0 ? ' · ' + requests.length : ''}
              </button>
            ))}
          </nav>
          {active && (
            <button
              className="wide primary"
              onClick={() => nav(clock?.room ? '/social?room=' + clock.room : '/focus')}
            >
              Return to timer · {clock?.subject} <ArrowRight />
            </button>
          )}
          {tab === 'friends' && (
            <>
              <section className="scene hero">
                <div className="rings" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <Timer />
                </div>
                <small>STUDY TOGETHER</small>
                <h2>
                  Focus with
                  <br />
                  your circle.
                </h2>
                <p>One timer. Your own goal.</p>
                <button className="primary" onClick={() => limited ? nav('/focus') : go('rooms')}>
                  {limited ? 'Solo focus' : 'Study rooms'} <ArrowRight />
                </button>
              </section>
              {signals
                .filter((r) => !blocked.includes(r.by) && friends.some((f) => f.friendUid === r.by))
                .map((s) => (
                  <div key={s.id} className="row panel">
                    <Avatar name={s.handle} />
                    <span>
                      @{s.handle}
                      <small>{s.kind}</small>
                    </span>
                    {s.room && (
                      <button className="primary" onClick={() => nav('/social?room=' + s.room)}>
                        Open
                      </button>
                    )}
                    <button
                      aria-label="Dismiss"
                      onClick={() => run(() => deleteDoc(ref('studySignals/' + s.id)))}
                    >
                      <X />
                    </button>
                  </div>
                ))}
              {requests.length > 0 && (
                <section className="panel">
                  <h2>Requests</h2>
                  {requests.map(pending)}
                </section>
              )}
              <header>
                <h2>
                  Your circle <em>{friends.length}</em>
                </h2>
              </header>
              {!friends.length && <p>Connect by @username or share your invite link.</p>}
              {friends.map((f) => (
                <button
                  className="row wide"
                  key={f.id}
                  onClick={() => {
                    pick(f);
                    open('friend');
                  }}
                >
                  <Avatar name={f.friendUsername} />
                  <span>
                    @{f.friendUsername}
                    <small>
                      {localStorage.getItem('partner:' + uid) === f.friendUid
                        ? 'Accountability partner'
                        : 'Connected'}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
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
              <button className="row wide" onClick={() => go('rankings')}>
                <span>
                  Compare XP<small>Friends and global standings</small>
                </span>
                <ArrowRight />
              </button>
              <Summary {...common} />
              {blocks.map((b) => (
                <div className="row" key={b.id}>
                  <span>@{b.handle}</span>
                  <button onClick={() => run(() => deleteDoc(ref('users/' + uid + '/blocked/' + b.id)))}>
                    Unblock
                  </button>
                </div>
              ))}
            </>
          )}
          {limited && ['rooms','rankings'].includes(tab) && <button onClick={() => nav('/focus')}>Open solo focus</button>}
          {!limited && tab === 'rooms' && <RoomList {...common} />}
          {!limited && tab === 'rankings' && <Board {...common} friends={friends} blocked={blocked} />}
          {tab === 'challenges' && (
            <>
              {!limited && <RoomList key="battle" {...common} challenge />}
              <h2>Habit sprints</h2>
              {challenges.map((c) => {
                const progress = calculateChallengeProgressFromHabits(
                  c,
                  readLocalHabits(),
                  readLocalLogs(),
                );
                return (
                  <section key={c.id} className="panel">
                    <h3>{c.title}</h3>
                    <p>{c.description}</p>
                    {c.participants?.[uid] ? (
                      <>
                        <progress max={100} value={progress.percent} />
                        <small>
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
            </>
          )}
        </>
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
              Scan a STREAK QR image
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
                    const url = new URL(codes[0]?.rawValue || 'about:blank');
                    if (url.origin !== location.origin || url.pathname !== '/social')
                      throw Error('Select a STREAK invite from this site.');
                    const id = url.searchParams.get('room');
                    if (id && codeValid(id)) {
                      close();
                      nav('/social?room=' + id);
                      return;
                    }
                    const name = url.searchParams.get('find') || '';
                    if (!/^[a-z0-9_]{3,20}$/.test(name)) throw Error('Invalid STREAK invite.');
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
                <button key={r} onClick={() => edit(r)}>
                  @{r}
                </button>
              ))}
            </>
          )}
          {searching ? (
            <p>Searching…</p>
          ) : (
            !matches.length &&
            !issue && (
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
          <p>Share your STREAK profile · @{me.handle}</p>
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
            </>
          )}
          <button
            onClick={() =>
              run(async () => {
                await setDoc(ref('users/' + uid + '/blocked/' + selected.friendUid), {
                  handle: selected.friendUsername,
                });
                await disconnect(uid, selected.friendUid);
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
