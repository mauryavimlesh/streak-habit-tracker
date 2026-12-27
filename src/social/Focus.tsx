import {DurationPicker} from './DurationPicker';
import {STOPWATCH} from './flexible';
import {recordLocal,DeviceHistory} from './deviceHistory';
import { StreakFocusView } from '../premium/StreakFocusView';
import { changePause, pauseTime, type Pause } from './pause';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { deleteDoc, updateDoc, where, limit } from 'firebase/firestore';
import { ArrowUpRight, Headphones, Square, Play, Plus, Share2, Youtube } from 'lucide-react';
import { codeValid, duration, displayTime, MIN, videoId } from './core';
import { Identity, createRoom, finish, join, person, roomRef, stamp, start, pausePath, togglePause } from './cloud';
import { Drawer, Share, Row, Run, useRecord, useRows, useTime, Avatar } from './ui';
import { readLocalHabits, getUserHabits, logHabit } from '../lib/habitService';
import { getTodayDateKey } from '../lib/dateUtils';
import { onHabitCompleted } from '../lib/eventDispatcher';

export type Props = {
  key?: string;
  friends?: Row[];
  signal?: (uid: string, kind: string, id: string) => Promise<void>;
  me: Identity;
  run: Run;
  fail: (e: any) => void;
  clock?: Row | null;
};
export function RoomList({ me, run, fail, challenge = false }: Props & { challenge?: boolean }) {
  const [create, set] = useState(challenge);
  const [title, name] = useState('');
  const [minutes, length] = useState(25);
  const [goal, target] = useState(challenge ? 300 : 60);
  const [open, change] = useState(false);
  const [raw, link] = useState('');
  const [code, edit] = useState('');
  const nav = useNavigate();
  const rooms = useRows(create ? '' : 'studyRooms', fail, where('open', '==', true), limit(40));
  const recent = localStorage.getItem('room:' + me.uid);
  const go = (id: string) => nav('/social?room=' + id);
  const video = videoId(raw);
  if (create)
    return (
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            if (!title.trim() || video === null) throw Error('Check your room name and video link.');
            const id = await createRoom(me, title.trim(), minutes, video, open, goal);
            localStorage.setItem('room:' + me.uid, id);
            go(id);
          });
        }}
      >
        <h2>{challenge ? 'Start a focus battle' : 'Create a study room'}</h2>
        <label>
          Room name
          <input
            required
            maxLength={48}
            placeholder="JEE evening revision"
            value={title}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <div className="line">
          <label>
            Round · min
            <input
              type="number"
              min={1}
              max={120}
              required
              value={minutes || ''}
              onChange={(e) => length(+e.target.value)}
            />
          </label>
          <label>
            Race goal · min
            <input
              type="number"
              min={1}
              max={10080}
              required
              value={goal || ''}
              onChange={(e) => target(+e.target.value)}
            />
          </label>
        </div>
        <label>
          YouTube live or video · optional
          <input
            type="url"
            placeholder="https://youtube.com/live/…"
            value={raw}
            onChange={(e) => link(e.target.value)}
          />
        </label>
        {video === null && <p role="alert">Paste a YouTube watch, live or short link.</p>}
        <div className="line">
          {['By link', 'Public'].map((v, i) => (
            <button type="button" aria-pressed={open === !!i} key={v} onClick={() => change(!!i)}>
              {v}
            </button>
          ))}
        </div>
        <p>
          {open
            ? 'Anyone signed in can find this room.'
            : 'Anyone with the invite link or code can join.'}{' '}
          Members see your handle, status and room minutes. Reach the goal to earn a trophy.
        </p>
        <div className="line">
          <button type="button" onClick={() => set(false)}>
            Cancel
          </button>
          <button className="primary" disabled={video === null}>
            Create room
          </button>
        </div>
      </form>
    );
  return (
    <>
      <button className="primary wide" onClick={() => set(true)}>
        <Plus />
        Create room
      </button>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const id = code.trim().split('room=').pop()!;
            if (!codeValid(id)) throw Error('Paste the full invite link or 20-character code.');
            go(id);
          });
        }}
      >
        <input
          placeholder="Room code or link"
          aria-label="Room code or link"
          value={code}
          onChange={(e) => edit(e.target.value)}
        />
        <button>Open</button>
      </form>
      {recent && codeValid(recent) && (
        <button className="wide" onClick={() => go(recent)}>
          Last room <ArrowUpRight />
        </button>
      )}
      <h2>Public rooms</h2>
      {!rooms.length && <p>No public rooms yet. Create one or invite your study group by link.</p>}
      {rooms.map((r) => (
        <button className="row wide" key={r.id} onClick={() => go(r.id)}>
          <Avatar name={r.handle} />
          <span>
            {r.title}
            <small>
              @{r.handle} · {r.minutes} min {r.video ? '· YouTube' : ''}
            </small>
          </span>
          <ArrowUpRight />
        </button>
      ))}
    </>
  );
}
function Sound({ room }: { room: boolean }) {
  const audio = useRef<AudioContext | null>(null);
  const [sound, set] = useState('');
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );
  function play(kind: string) {
    void audio.current?.close();
    audio.current = null;
    if (!kind) {
      set('');
      return;
    }
    const ctx = new AudioContext();
    audio.current = ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const noise = Math.random() * 2 - 1;
      last = (last + 0.02 * noise) / 1.02;
      data[i] =
        kind === 'Brown noise'
          ? last * 0.6
          : noise * 0.04 * (1 + 0.18 * Math.sin((i * 2 * Math.PI) / data.length));
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(ctx.destination);
    source.start();
    set(kind);
  }
  return (
    <div className="line">
      <Headphones />
      <select aria-label="Ambient sound" value={sound} onChange={(e) => play(e.target.value)}>
        <option value="">Quiet library</option>
        {room && <option>Soft rain</option>}
        <option>Brown noise</option>
      </select>
    </div>
  );
}
function Player({ video }: { video: string }) {
  const [load, set] = useState(false);
  if (!video) return null;
  return (
    <section className="panel">
      {load ? (
        <iframe
          allow="encrypted-media; picture-in-picture; fullscreen"
          title="Study with me"
          referrerPolicy="strict-origin-when-cross-origin"
          src={'https://www.youtube-nocookie.com/embed/' + video + '?playsinline=1'}
        />
      ) : (
        <button onClick={() => set(true)}>
          <Youtube />
          Load Study With Me
        </button>
      )}
      <a href={'https://www.youtube.com/watch?v=' + video} target="_blank" rel="noreferrer">
        Open on YouTube ↗
      </a>
    </section>
  );
}
function Ring({ ms, full }: { ms: number; full: number }) {
  return (
    <div
      className="dial"
      style={
        { '--progress': Math.min(1, Math.max(0, 1 - ms / full)) * 360 + 'deg' } as React.CSSProperties
      }
    >
      <div>
        <small>{ms > 0 ? 'FOCUS' : 'ROUND COMPLETE'}</small>
        <strong>{duration(ms)}</strong>
        <span>{Math.round(full / MIN)} min session</span>
      </div>
    </div>
  );
}
function Members({ people, goal, now }: { people: Row[]; goal: number; now: number }) {
  const sorted = [...people].sort((a, b) => b.minutes - a.minutes);
  return (
    <section className="panel">
      <h2>Room standings</h2>
      <p>
        {displayTime(people.reduce((s, p) => s + p.minutes, 0))} together · Goal {displayTime(goal)} each
      </p>
      {sorted.map((p, i) => (
        <div className="row" key={p.id}>
          <Avatar name={p.handle} />
          <span>
            @{p.handle} {p.reaction}
            <small>{now - (p.seen?.toMillis() || 0) > 95000 ? 'Away' : p.status}</small>
          </span>
          <b>
            {p.minutes >= goal ? '🏆 ' : i === 0 && p.minutes ? '★ ' : ''}
            {displayTime(p.minutes)}
          </b>
        </div>
      ))}
    </section>
  );
}
export function Session({ deviceOwner='guest', id = '', me, clock, run, fail, friends, signal }: Props & { id?: string; deviceOwner?:string }) {
  const prefix=deviceOwner==='guest'?'guest-':'streak-device:'+deviceOwner+':';
  const nav = useNavigate();
  const now = useTime();
  const room = useRecord(id ? 'studyRooms/' + id : '', fail);
  const member = useRecord(id ? 'studyRooms/' + id + '/people/' + me.uid : '', fail);
  const people = useRows(id && member ? 'studyRooms/' + id + '/people' : '', fail);
  const here = people.filter((p) => now - (p.seen?.toMillis() || 0) < 95000);
  const [mins, select] = useState(() => !me.uid && localStorage.getItem(prefix+'clock') ? Number(localStorage.getItem(prefix+'length')) || 25 : 25);
  const [task, edit] = useState(() => !me.uid && localStorage.getItem(prefix+'clock') ? localStorage.getItem(prefix+'subject') || 'Solo focus' : 'Physics');
  const [draft,setDraft]=useState(mins);
  const configure=()=>{setDraft(mins);settings(true)};
  const [options, settings] = useState(false);
  const [raining,rain] = useState(false);
  const videoInput = useRef<HTMLInputElement>(null);
  const [url, link] = useState('');
  const [immersive, expand] = useState(false);
  const [share, set] = useState(false);
  const [earned, result] = useState<number | null>(null);
  const [breakEnd, rest] = useState(0);
  const [solo, setSolo] = useState(() => Number(localStorage.getItem(prefix+'clock') || 0));
  const guest = !me.uid;
  const pausedDoc = useRecord(!guest && !id ? pausePath(me.uid) : '',fail);
  const [localPause,setLocalPause] = useState<Pause>(() => {
    try { return JSON.parse(localStorage.getItem(prefix+'pause') || 'null'); } catch { return null; }
  });
  const host = room?.host === me.uid;
  const began = room?.started?.toMillis() || 0;
  const startAt = clock?.started?.toMillis() || 0;
  const active = !!startAt && clock?.room === id;
  const sessionId = guest ? solo : startAt;
  const pause = guest ? localPause : pausedDoc as unknown as Pause;
  const paused = !id && pause?.session === sessionId && !!pause?.since;
  const ready = guest || !!id || pausedDoc !== undefined;
  const extra = pauseTime(pause,sessionId,now);
  function flip() {
    if (!guest) return run(() => togglePause(me.uid,startAt));
    const next = changePause(localPause,solo,Date.now());
    localStorage.setItem(prefix+'pause',JSON.stringify(next));
    setLocalPause(next);
  }
  const end = id
    ? active
      ? Math.min(began + room?.minutes * MIN, startAt + clock?.minutes * MIN)
      : began + room?.minutes * MIN
    : guest
      ? solo + extra
      : startAt + (clock?.minutes || 0) * MIN + extra;
  const live = !!began && end > now;
  const running = guest ? !!solo : active;
  const progress = useRef(0);
  useEffect(() => {
    // The roster listener wakes this effect when another member joins.
    if (!id || !member || room?.closed || people.length < 2) return;
    const beat = () => {
      if (!document.hidden) updateDoc(person(id, me.uid), { seen: stamp() }).catch(fail);
    };
    beat();
    const interval = setInterval(beat, 40000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [id, me.uid, !!member, room?.closed, people.length > 1]);
  const [autoLoggedHabit, setAutoLoggedHabit] = useState<{ name: string; xpAwarded: number } | null>(null);

  const tryAutoLogFocusHabit = async (sessionSubject: string) => {
    try {
      let allHabits = readLocalHabits();
      if (allHabits.length === 0 && !guest && me.uid) {
        allHabits = await getUserHabits(me.uid);
      }
      const habits = allHabits.filter((h) => !h.archived && h.id);
      if (habits.length === 0) return;
      const needle = (sessionSubject || '').trim().toLowerCase();
      const keywords = ['study', 'focus', 'deep work', 'read', 'revision', 'physics', 'coding'];
      const match =
        (needle && habits.find((h) => h.name.toLowerCase().includes(needle) || needle.includes(h.name.toLowerCase()))) ||
        (!id ? habits.find((h) => keywords.some((kw) => h.name.toLowerCase().includes(kw))) : undefined);
      if (!match || !match.id) return;

      const todayStr = getTodayDateKey();
      const target = match.targetValue || 1;
      await logHabit({
        habitId: match.id,
        userId: me.uid || 'local',
        date: todayStr,
        status: 'completed',
        progressValue: target,
        targetValue: target,
        minimumTarget: match.minimumTarget ?? target,
        targetUnit: match.targetUnit,
        note: `Auto-logged from Focus session${sessionSubject ? `: ${sessionSubject}` : ''}`,
      });
      const xpResult = await onHabitCompleted({
        userId: me.uid || 'local',
        habitId: match.id,
        habitName: match.name,
        category: match.category,
      });
      const xpAwarded = xpResult?.awarded ? xpResult.xpAwarded : 0;
      setAutoLoggedHabit({ name: match.name, xpAwarded });
    } catch (err) {
      console.warn('Auto habit log from focus skipped:', err);
    }
  };

  const stop = () =>
    run(async () => {
      if (guest) {
        if(!solo)return;
        const ended=Date.now();
        const started=solo-mins*MIN;
        const seconds=Math.min(mins*60,Math.max(0,Math.floor((ended-started-pauseTime(localPause,solo,ended))/1000)));
        let saved=true;
        try{await recordLocal(deviceOwner,started,seconds,task.trim()||'Solo focus')}catch{saved=false}
        localStorage.removeItem(prefix+'clock');
        localStorage.removeItem(prefix+'pause');
        localStorage.removeItem(prefix+'length');
        localStorage.removeItem(prefix+'subject');
        setLocalPause(null);
        setSolo(0);
        result(0);
        if (seconds >= 60) {
          void tryAutoLogFocusHabit(task.trim());
        }
        if(!saved)throw Error("Timer stopped. Browser storage unavailable, session not saved.");
        return;
      }
      const n = await finish(me, startAt, end);
      result(n);
      if (n >= 1) {
        const sessionSubject = id ? String(room?.title || clock?.subject || '') : String(clock?.subject || task.trim());
        void tryAutoLogFocusHabit(sessionSubject);
      }
    });
  useEffect(() => {
    if (ready && !paused && running && end && now >= end + 1200 && progress.current !== (startAt || solo)) {
      progress.current = startAt || solo;
      void stop();
    }
  }, [ready, paused, running, end, now, startAt, solo]);
  useEffect(() => {
    if (!id && ready && (guest || clock !== undefined) && new URLSearchParams(location.search).get('video') === '1') {
      videoInput.current?.scrollIntoView({block:'center'});
      videoInput.current?.focus({preventScroll:true});
    }
  },[id,guest,ready,clock===undefined]);
  if (!guest && (clock === undefined || !ready)) return <p>Connecting to your timer…</p>;
  if (startAt && !active)
    return (
      <button onClick={() => nav(clock?.room ? '/social?room=' + clock.room : '/focus')}>
        Return to running timer →
      </button>
    );
  if (id && (!room || member === undefined))
    return <p>{room === null ? 'Room not found. Check the code.' : 'Opening room…'}</p>;
  if (id && room?.closed && !running) return <p>This room is closed.</p>;
  if (id && !member && !running)
    return (
      <section className="panel">
        <h2>{room?.title}</h2>
        <p>
          Hosted by @{room?.handle} · {room?.minutes} min rounds
        </p>
        <p>Joining shares your handle, presence and time in this room with members.</p>
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              await join(id, me);
              localStorage.setItem('room:' + me.uid, id);
            })
          }
        >
          Join room
        </button>
      </section>
    );
  if (id && room?.closed && running)
    return <button onClick={stop}>Room closed · Save elapsed time</button>;
  const begin = () =>
    run(async () => {
      result(null);
      rest(0);
      if (guest) {
        const until = Date.now() + mins * MIN;
        localStorage.setItem(prefix+'clock', String(until));
        localStorage.setItem(prefix+'subject', task.trim());
        localStorage.setItem(prefix+'length', String(mins));
        setSolo(until);
        return;
      }
      await start(
        me,
        id,
        id ? room?.minutes : mins,
        id ? room?.title : task.trim() || 'Solo focus',
        !!id && host && !live,
      );
    });
  const subject = (running && !guest ? clock?.subject : task) || 'Solo focus';
  const total = (active ? clock?.minutes : mins) * 60;
  const subjects = Array.from(new Set(['Physics','Mathematics','Chemistry','Reading',subject]));
  return (
    <>
      {id && (
        <header>
          <div>
            <small>
              @{room?.handle} · {room?.open ? 'Public' : 'By link'}
            </small>
            <h2>{room?.title}</h2>
          </div>
          <button className="orb" aria-label="Share room" onClick={() => set(true)}>
            <Share2 />
          </button>
        </header>
      )}
      {share && (
        <Drawer name="Invite to room" close={() => set(false)}>
          <p>Room code</p>
          <code>{id}</code>
          <Share url={location.origin + '/social?room=' + id} run={run} />
          {friends
            ?.filter((f) => !people.some((p) => p.id === f.friendUid))
            .map((f) => (
              <button
                key={f.id}
                onClick={() => run(() => signal!(f.friendUid, 'Study invite', id), 'Study invite sent')}
              >
                Invite @{f.friendUsername}
              </button>
            ))}
        </Drawer>
      )}
      {!id ? <div className={immersive ? 'immersive panel' : ''}>
        {!running&&<button className="wide" onClick={configure}>{mins===STOPWATCH?'Stopwatch':mins+' min'} · Change timer</button>}
        <StreakFocusView subjects={subjects.map(name=>({id:name,name,icon:name==='Reading'?'book':name==='Mathematics'?'pencil':'atom'}))}
          selectedSubjectId={subject} onSelectSubject={value=>{edit(value);if(guest&&running)localStorage.setItem(prefix+'subject',value)}} totalSeconds={total}
          remainingSeconds={running ? Math.max(0,Math.min(total,Math.ceil((end-now)/1000))) : total}
          isRunning={running && !paused} hasStarted={running} onStop={stop}
          onTogglePause={running ? (now>=end ? stop : flip) : begin} onAudioError={fail} onRainToggle={rain}
          onOpenOptions={configure} onBack={()=>immersive ? expand(false) : nav('/')}/>
        {options && <Drawer name="Session options" close={()=>settings(false)}>
          {!running && <>
            <label>Subject<input maxLength={60} value={task} onChange={e=>edit(e.target.value)} placeholder="What are you studying?" /></label>
            <h3>Duration</h3>
            <DurationPicker value={draft} choose={setDraft}/>
          </>}
          <button onClick={()=>{expand(!immersive); settings(false)}}>{immersive?'Exit focus view':'Focus view'}</button>
          <button className="primary" disabled={!running&&!draft} onClick={()=>{if(!running)select(draft);settings(false)}}>Done</button>
        </Drawer>}
      </div> :
      <section className={'panel scene' + (immersive ? ' immersive' : '')}>
        <button className="text expand" onClick={() => expand(!immersive)}>
          {immersive ? 'Exit focus view' : 'Focus view'}
        </button>
        <div className="presence">
          {here.slice(0,5).map(p=><Avatar key={p.id} name={p.handle} />)}
          <small>{here.length} here · {live ? here.filter(p=>p.status==='Focusing').length : 0} focusing</small>
        </div>
        <Ring ms={running || live ? end - now : room?.minutes * MIN} full={room?.minutes * MIN}/>
        {running ? <button onClick={stop}><Square size={16}/>{now >= end ? 'Save session' : 'Finish early'}</button>
         : !host && !live ? <p>Waiting for the host to start a round.</p>
         : <button className="primary" onClick={begin}><Play/>{live ? 'Join timer' : 'Start round'}</button>}
      </section>}
      {guest&&<DeviceHistory owner={deviceOwner}/>}
      <div style={{textAlign:'center'}}>
        {guest ? (
          <p>Local timer · No Focus XP is recorded.</p>
        ) : (
          <p>
            1 Focus XP per full minute.{' '}
            {id ? 'Join the timer to log your time.' : 'Your subject stays private.'}
          </p>
        )}
        {earned !== null && !running && (
          <div role="status" className="space-y-2">
            <div>
              {guest ? 'Session finished' : earned + ' min saved · +' + earned + ' Focus XP'}{' '}
              <button onClick={() => rest(Date.now() + 5 * MIN)}>
                {breakEnd > now ? 'Break ' + duration(breakEnd - now) : '5 min break'}
              </button>
            </div>
            {autoLoggedHabit && (
              <p className="text-xs font-semibold text-amber-300">
                Auto-checked habit: {autoLoggedHabit.name}
                {autoLoggedHabit.xpAwarded > 0 ? ` (+${autoLoggedHabit.xpAwarded} XP)` : ''}
              </p>
            )}
          </div>
        )}
      </div>
      {id && member && (
        <>
          <div className="line">
            {['👏', '🔥', '☕', '👋'].map((emoji) => (
              <button
                key={emoji}
                onClick={() =>
                  run(() =>
                    updateDoc(person(id, me.uid), {
                      reaction: member.reaction === emoji ? '' : emoji,
                      seen: stamp(),
                    }),
                  )
                }
              >
                {emoji}
              </button>
            ))}
          </div>
          <Members people={people} goal={room?.goal} now={now} />
        </>
      )}
      {!raining && <Sound room={!!id} />}
      {!id && (
        <>
          <input
            ref={videoInput} aria-label="YouTube link"
            placeholder="Paste YouTube live or video URL"
            value={url}
            onChange={(e) => link(e.target.value)}
          />
          {videoId(url) === null && <p>Enter a valid YouTube URL.</p>}
        </>
      )}
      {!id && !url && (
        <a
          target="_blank"
          rel="noreferrer"
          href="https://www.youtube.com/results?search_query=study+with+me+live"
        >
          Find Study With Me streams on YouTube ↗
        </a>
      )}
      <Player video={id ? room?.video : videoId(url) || ''} />
      {id && !running && (
        <button
          onClick={() =>
            run(async () => {
              if (
                !confirm(host ? 'Close this room for everyone?' : 'Leave and remove your room minutes?')
              )
                return;
              if (host) await updateDoc(roomRef(id), { closed: true, open: false });
              else await deleteDoc(person(id, me.uid));
              localStorage.removeItem('room:' + me.uid);
              nav('/social?tab=rooms');
            })
          }
        >
          {host ? 'Close room' : 'Leave room'}
        </button>
      )}
    </>
  );
}
