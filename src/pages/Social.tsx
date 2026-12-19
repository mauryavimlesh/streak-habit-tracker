import {PublicLibrary} from '../social/PublicLibrary';
import {Library} from '../social/Library';
import {displayTime} from '../social/core';
import {Direct,Preview} from '../social/Thread';
import {MeetJoin} from '../social/MeetJoin';
import {Search,SquarePen,UserRoundPlus,ChevronRight} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router';
import { addDoc, collection, deleteDoc, setDoc, updateDoc, where } from 'firebase/firestore';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Ellipsis,
  Plus,
  X,
  Flag,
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
import { codeValid } from '../social/core';
import { Avatar, Drawer, Run, Row, Share, useRows, useRecord } from '../social/ui';
import { RoomList, Session } from '../social/Focus';
import { Board, Summary } from '../social/Board';
import '../social/style.css';

export default function Social(){
  const [attempt,retry]=useState(0);
  return <ConnectScreen key={attempt} reconnect={()=>retry(n=>n+1)}/>;
}
function ConnectScreen({reconnect}:{key?:number;reconnect:()=>void}) {
  const { user, profile } = useAuth();
  const me = { uid: user?.uid || '', handle: profile?.userName || '' };
  const nav = useNavigate();
  const [q] = useSearchParams();
  const solo = useLocation().pathname === '/focus';
  const code = q.get('room') || '';
  const room = codeValid(code) ? code : '';
  const requested = q.get('tab');
  const tab = room ? 'rooms' : requested === 'library' || requested === 'rooms' || requested === 'challenges' || requested === 'rankings' ? requested : 'friends';
  const ranking = !solo && tab === 'rankings';
  const [panel, open] = useState(q.has('blocked')?'blocked':q.has('requests')?'requests':q.has('find') ? 'search' : '');
  const [term, edit] = useState(q.get('find') || '');
  const [selected, pick] = useState<Row | null>(null);
  const [matches, show] = useState<PublicUserProfile[]>([]);
  const [searching, wait] = useState(false);
  const viewProfile=(row:Row)=>{pick(row);open('friend')};
  const [classic,showClassic]=useState(false);
  const [summary,showSummary]=useState(false);
  const [quota,setQuota]=useState(false);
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
    if (String(e?.code).split('/').pop()==='resource-exhausted') {
      setQuota(true);
      warn('Cloud usage limit reached. Group sync is paused until capacity returns.');
      return;
    }
    const code=String(e?.code||'').split('/').pop()!;
    const errors:Record<string,string>={
      'permission-denied':'Access denied. Check your group membership.',
      'unauthenticated':'Your session expired. Sign in again.',
      'unavailable':'Sync is temporarily unavailable. You can still join Google Meet.',
      'deadline-exceeded':'Sync took too long. Try reconnecting.',
      'failed-precondition':'This data needs a server update before it can load.',
      'invalid-argument':'Check the details and try again.',
    };
    warn(navigator.onLine===false?'Offline. Your local timer is available.':errors[code]||(code?'Sync paused ('+code+').':e?.message||'Please try again.'));
  };
  useEffect(()=>{showClassic(false);showSummary(false)},[tab,solo,room]);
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
  const localOnly=solo && !room && q.get('local')==='1';
  const uid = localOnly ? '' : me.uid;
  const friendsTab=!solo && tab==='friends';
  const needRequests=!solo && (friendsTab || ['search','requests','friend'].includes(panel));
  const [limited, setLimited] = useState(false);
  const cloudError = (error: any) => {
    if (error.code === 'permission-denied') setLimited(true);
    else fail(error);
  };
  const clock = useRecord(uid ? 'focusClocks/' + uid : '', cloudError);
  const friendStats=useRecord(panel==='friend' && selected?.friendUid ? 'focusScores/'+selected.friendUid : '',fail);
  const mine = useRecord(uid ? 'focusScores/' + uid : '', cloudError);
  const friends = useRows(uid && !solo && tab!=='library' ? 'friends' : '', fail, where('userId', '==', uid));
  const incoming = useRows(uid && needRequests ? 'friend_requests' : '', fail, where('receiverUid', '==', uid), where('status','==','pending'));
  const outgoing = useRows(uid && needRequests && !!panel ? 'friend_requests' : '', fail, where('senderUid', '==', uid), where('status','==','pending'));
  const signals = useRows(uid && friendsTab ? 'studySignals' : '', cloudError, where('to', '==', uid));
  const blocks = useRows(uid && !solo ? 'users/' + uid + '/blocked' : '', fail);
  const lastRoom = localStorage.getItem('room:' + uid) || '';
  const sharedId = !limited && !solo && tab === 'friends' && codeValid(lastRoom) ? lastRoom : '';
  const forgetOldRoom=(e:any)=>{
    if(e.code==='permission-denied'||e.code==='not-found'){localStorage.removeItem('room:'+uid);setNow(Date.now())}
    else fail(e);
  };
  const shared = useRecord(sharedId ? 'studyRooms/' + sharedId : '',forgetOldRoom);
  const joined = useRecord(sharedId && shared && !shared.closed && shared.started ? 'studyRooms/' + sharedId + '/people/' + uid : '',forgetOldRoom);
  const recentRoom = sharedId && joined && shared && !shared.closed ? shared : null;
  const blocked = blocks.map((b) => b.id);
  const visibleFriends = friends.filter(f => f.status === 'accepted' && !blocked.includes(f.friendUid));
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    if (!recentRoom) return;
    setNow(Date.now());
    const timer=setInterval(()=>setNow(Date.now()),15000);
    return ()=>clearInterval(timer);
  },[recentRoom?.id]);
  const live = !!recentRoom?.started && recentRoom.started.toMillis()+recentRoom.minutes*60000>now;
  const participants = useRows(live ? 'studyRooms/' + sharedId + '/people' : '',forgetOldRoom);
  const present = participants.filter(p=>!blocked.includes(p.id) && now-(p.seen?.toMillis()||0)<95000);
  const focusing = present.filter(p=>live && p.status==='Focusing');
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
  const common = { me, clock, fail, run, friends:visibleFriends, signal };
  const active = clock?.started;
  const go = (t: string) => nav('/social?tab=' + t);
  const close = () => {
    if(q.has('requests')||q.has('blocked'))nav('/social',{replace:true});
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
        <aside className="sync-note" role="status">
          <span>{issue}</span>
          {!quota&&<button type="button" disabled={busy} onClick={reconnect}>Reconnect</button>}
          <button aria-label="Dismiss notice" onClick={()=>warn('')}>×</button>
        </aside>
      )}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {busy && <p role="status">Saving…</p>}
    </>
  );
  const decide=(r:Row,yes:boolean)=>run(async()=>{
    if(yes)await accept(r,me);
    else await updateDoc(ref('friend_requests/'+r.id),{status:'rejected',updatedAt:stamp()});
    close();
  },yes?'Connected':'Request declined');
  const pending = (r:Row)=><div className="request-item" key={r.id}>
    <button className="inbox-row" onClick={()=>viewProfile({...r,friendUid:r.senderUid,friendUsername:r.senderUsername})}>
      <Avatar name={r.senderUsername}/><span>@{r.senderUsername}<small>View profile</small></span><ChevronRight size={17}/>
    </button>
    <div className="decisions"><button disabled={busy} className="primary" onClick={()=>decide(r,true)}>Accept</button><button disabled={busy} onClick={()=>decide(r,false)}>Decline</button></div>
  </div>;
  const incomingProfile=requests.find(r=>r.senderUid===selected?.friendUid);
  const all=tab==='friends'&&requested!=='friends';
  return (
    <div className={solo||ranking?'study':'study connect-page'}>
      {room && <header>
        <button className="orb" aria-label="Back to rooms" onClick={() => go('rooms')}><ArrowLeft/></button>
        <h1>Study room</h1>
      </header>}
      {!panel && feedback}
      {localOnly&&<p role="status">Device-only timer · No cloud history or XP</p>}
      {quota && !localOnly && <button onClick={()=>nav('/focus?local=1')}>Use a device-only timer · no cloud credit</button>}
      {limited && (
        <p role="status">Classic rooms and rankings are unavailable. You can still focus on this device.</p>
      )}
      {limited && room ? <button onClick={() => nav('/focus')}>Start a local timer</button> : solo || room ? (
        <>
          <Session deviceOwner={me.uid||'guest'} key={(localOnly?'local':room || 'solo')+me.uid} id={room} {...common} me={limited || localOnly ? {uid:'',handle:''} : me} />
          {solo && uid && !limited && <details onToggle={e=>showSummary(e.currentTarget.open)}><summary>My focus history</summary>{summary&&<Summary {...common} />}</details>}
          {solo && !limited && (
            <button onClick={() => go('rooms')}>
              Study with friends <ArrowRight />
            </button>
          )}
        </>
      ) : (
        <>
          {!ranking&&<>
            <header className="inbox-head"><h1>Connect</h1>
              <button aria-label="Search people" onClick={()=>open('search')}><Search/></button>
              <button aria-label="New" onClick={()=>open('new')}><SquarePen/></button>
            </header>
            {tab!=='library'&&<button className="hall-entry" onClick={()=>go('library')}>
              <span className="shelf" aria-hidden="true"><i/><i/><i/><i/></span>
              <span>Global Library<small>Study live · Google Meet</small></span><ArrowRight size={18}/>
            </button>}
            {tab!=='library'&&<button className="requests-link" onClick={()=>open('requests')}><UserRoundPlus size={18}/>Requests <b>{requests.length||''}</b><ChevronRight size={16}/></button>}
            <nav className="inbox-tabs">{['All','Friends','Groups','Challenges'].map((label,i)=><button key={label} aria-pressed={[all,tab==='friends'&&!all,tab==='rooms',tab==='challenges'][i]} onClick={()=>i===0?nav('/social'):go(['','friends','rooms','challenges'][i])}>{label}</button>)}</nav>
            {tab==='library'&&<PublicLibrary key={uid+String(limited||quota)} {...common} backup={limited||quota} blocked={blocked}/> }
            {all&&<Library compact key={uid} {...common} blocked={blocked}/>}
            {tab==='friends'&&<div>{visibleFriends.map(f=><div className="friend-line" key={f.id}>
              <button aria-label={'View profile @'+f.friendUsername} onClick={()=>viewProfile(f)}><Avatar name={f.friendUsername}/></button>
              <button className="inbox-row" onClick={()=>{pick(f);open('dm')}}><span>@{f.friendUsername}<Preview uid={uid} peer={f.friendUid} label={focusing.some(p=>p.id===f.friendUid)?'Studying now':'Message'}/></span><ChevronRight size={16}/></button>
            </div>)}
            {!visibleFriends.length&&<button className="inbox-row" onClick={()=>open('search')}><Search size={18}/>Find friends by username</button>}</div>}
          </>}
          {active && tab!=='library' && (
            <button
              className="wide primary"
              onClick={() => nav(clock?.subject==='Live Library' && !clock?.room ? '/social?tab=library' : clock?.room ? '/social?room=' + clock.room : '/focus')}
            >
              Return to timer · {clock?.subject} <ArrowRight />
            </button>
          )}
          {tab === 'friends' && (
            <>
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
              <details><summary>Study tools</summary>
              <MeetJoin/>
              <button onClick={()=>nav('/focus?video=1')}>Study with me · YouTube</button>
              {recentRoom&&live&&<button onClick={()=>nav('/social?room='+recentRoom.id)}>Open {recentRoom.title}</button>}
              <button className="row wide" onClick={() => go('rankings')}>
                <span>
                  Compare XP<small>Friends and global standings</small>
                </span>
                <ArrowRight />
              </button>
              <details onToggle={e=>showSummary(e.currentTarget.open)}><summary>My focus history</summary>{summary&&<Summary {...common} />}</details>
              </details>
            </>
          )}
          {limited && ['rooms','rankings'].includes(tab) && <button onClick={() => nav('/focus')}>Open solo focus</button>}
          {tab === 'rooms' && <>
            <Library creating={q.get('new')==='1'} key={uid} {...common} blocked={blocked}/>
            {!limited&&<details onToggle={e=>showClassic(e.currentTarget.open)}><summary>Classic study rooms</summary>{classic&&<RoomList {...common}/>}</details>}
          </>}
          {!limited && tab === 'rankings' && <Board {...common} friends={visibleFriends} blocked={blocked} />}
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
      {panel==='dm'&&selected&&visibleFriends.some(f=>f.friendUid===selected.friendUid)&&<Direct uid={uid} peer={selected} back={close} profile={()=>open('friend')}/>}
      {panel==='blocked'&&<Drawer name="Blocked accounts" close={close}>
        {feedback}{!blocks.length&&<p>No blocked accounts</p>}
              {blocks.map((b) => (
                <div className="row" key={b.id}>
                  <span>@{b.handle}</span>
                  <button onClick={() => run(() => deleteDoc(ref('users/' + uid + '/blocked/' + b.id)))}>
                    Unblock
                  </button>
                </div>
              ))}
      </Drawer>}
      {panel==='new'&&<Drawer name="New" close={close}>
        <button onClick={()=>open('search')}>Find people</button>
        <button onClick={()=>{close();nav('/social?tab=rooms&new=1')}}>New group</button>
        <button onClick={()=>open('invite')}>Invite friends</button>
        <button onClick={()=>nav('/meet')}>Google Meet</button>
        <button onClick={()=>nav('/focus')}>Study solo</button>
      </Drawer>}
      {panel==='requests'&&<Drawer name="Requests" close={close}>
        {feedback}
        {!requests.length&&!sent.length&&<p>No pending requests</p>}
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
        <button onClick={()=>nav('/settings')}>Notification settings</button>
      </Drawer>}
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
          <div className="person"><Avatar name={selected.friendUsername}/><strong>@{selected.friendUsername}</strong>
            <small>{incomingProfile?'Wants to connect with you':'Friend'}</small>
          </div>
          {incomingProfile&&<div className="decisions"><button className="primary" onClick={()=>decide(incomingProfile,true)}>Accept</button><button onClick={()=>decide(incomingProfile,false)}>Decline</button></div>}
          {visibleFriends.some(f=>f.friendUid===selected.friendUid)&&<button className="primary" onClick={()=>open('dm')}>Message</button>}
          {friendStats===null&&<small>No public study stats</small>}
          {friendStats && <section className="library">
            <h2>{displayTime(friendStats.total)} focused</h2>
            <p>{friendStats.xp} XP · Lifetime</p>
            <small>Join the same library to share habit streaks.</small>
          </section>}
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
              <details><summary>More options</summary>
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
              </button></details>
            </>
          )}
          <button
            onClick={() =>
              run(async () => {
                await setDoc(ref('users/' + uid + '/blocked/' + selected.friendUid), {
                  handle: selected.friendUsername,
                });
                if(incomingProfile)await updateDoc(ref('friend_requests/'+incomingProfile.id),{status:'rejected',updatedAt:stamp()});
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
