import React,{useEffect,useRef,useState} from 'react';
import {BookOpen,Video,ArrowLeft,Headphones} from 'lucide-react';
import {useNavigate} from 'react-router';
import type {Props} from './Focus';
import {useTime,useRecord,Drawer} from './ui';
import {start,finish,togglePause,pausePath} from './cloud';
import {pauseTime,changePause,type Pause} from './pause';
import {clockText,STOPWATCH} from './flexible';
import {DurationPicker} from './DurationPicker';
import {meetCode} from './meetTime';
import {syncAttendance} from './MeetStudy';
import {tally,displayTime} from './core';
import {LibraryOwner} from './LibraryOwner';
import {useGlobalAccess,type Seat,ALWAYS,clearSeat,publishSeat,blockReader} from './globalAccess';
import {recordLocal} from './deviceHistory';
import './style.css';
import './studio.css';

type Local={started:number;minutes:number;pause?:Pause};
export function BackupLibrary({uid}:{uid:string}){
  const [error,warn]=useState('');
  const fail=()=>warn('This action needs a connection. Try again.');
  const nav=useNavigate();
  const lock=useRef(false);
  return <main className="study connect-page">
    <button onClick={()=>nav('/') }><ArrowLeft size={16}/> Back to today</button>
    <small>Profile sync paused · Study time saves on this device.</small>
    {error&&<p role="alert">{error}</p>}
    <PublicLibrary key={uid} backup me={{uid,handle:''}} blocked={[]} fail={fail} run={async job=>{
      if(lock.current)return;
      lock.current=true;warn('');
      try{await job()}catch{fail()}finally{lock.current=false}
    }}/>
  </main>
}
export function PublicLibrary({me,clock,run,fail,blocked,backup=false}:Props&{blocked:string[];backup?:boolean}){
  const now=useTime(),uid=me.uid;
  const access=useGlobalAccess(uid,now);
  const {config,open,owner,banned,rows}=access;
  const code=open?meetCode(config!.code):'';
  const [minutes,setMinutes]=useState(STOPWATCH);
  const [draft,setDraft]=useState(STOPWATCH);
  const [options,edit]=useState(false);
  const [message,say]=useState('');
  const key='library.local.'+uid;
  const [local,setLocal]=useState<Local|null>(()=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}});
  function persist(next:Local|null){
    if(next)localStorage.setItem(key,JSON.stringify(next));else localStorage.removeItem(key);
    setLocal(next);
  }
  const visit='meet:library:'+uid+':'+code;
  const [joined,mark]=useState(0);
  useEffect(()=>mark(Number(localStorage.getItem(visit)||0)),[visit]);
  const session=local?.started||clock?.started?.toMillis()||0;
  const active=!!local||!!session&&!clock?.room&&clock?.subject==='Live Library';
  const state=useRecord(active&&!local?pausePath(uid):'',fail);
  const ready=!!local||state!==undefined;
  const pause=local?.pause||state as unknown as Pause;
  const paused=pause?.session===session&&!!pause.since;
  const elapsed=Math.max(0,now-session-pauseTime(pause,session,now));
  const goal=local?.minutes||clock?.minutes||minutes;
  const seconds=Math.min(goal*60,Math.floor(elapsed/1000));
  const device=backup||!!local;
  const [sharing,share]=useState(false);
  useEffect(()=>{
    if(!active||!ready||!open||!sharing)return;
    void publishSeat(uid,seconds,goal,paused).catch(()=>{share(false);say('Timer is private. Could not share it.')});
  },[active,ready,open,sharing,paused,session,uid]);
  function hide(){
    void run(async()=>{await clearSeat(uid);share(false);say('Timer hidden.')});
  }
  const end=()=>run(async()=>{
    if(local){
      await recordLocal(uid,session,seconds,'Live Library');
      persist(null);say('Saved on this device.');
    }else{
      const saved=await finish(me,session,Date.now());
      say(saved?'Saved '+displayTime(saved)+' to Focus history.':'Under a minute. No study minutes added.');
    }
    share(false);
    void clearSeat(uid).catch(()=>say('Session ended. Could not clear the shared timer.'));
  });
  const auto=useRef(0);
  useEffect(()=>{
    if(active&&ready&&!paused&&elapsed>=goal*60000+1200&&auto.current!==session){
      auto.current=session;void end();
    }
  },[active,ready,paused,elapsed,session]);
  function join(video:boolean){
    if(!open||!code)return;
    if(video){
      window.open('https://meet.google.com/'+code,'_blank','noopener,noreferrer');
      const at=joined||Date.now();mark(at);localStorage.setItem(visit,String(at));
    }
    if(!session)void run(async()=>{
      say('');
      if(device)persist({started:Date.now(),minutes});
      else await start(me,'',minutes,'Live Library');
      share(true);
    });
  }
  const seats=Object.entries(rows as Record<string,Seat>).flatMap(([id,r])=>{
    const age=Math.max(0,now-r.at);
    const value=r.seconds+(r.paused?0:Math.floor(age/1000));
    return blocked.includes(id)||age>21600000||value>=r.minutes*60?[]:[{id,value,paused:r.paused}];
  }).sort((a,b)=>Number(a.paused)-Number(b.paused)||b.value-a.value);
  if(!uid)return <p>Sign in to join the Global Library.</p>;
  return <div className="global-room">
    <section className="study-hall">
      <div className="room-status"><BookOpen size={17}/> GLOBAL LIBRARY <span>{open?'● Open':banned?'Blocked':config===undefined?'Checking…':'Closed'}</span></div>
      <h2>{active?(ready?clockText(seconds):'…'):'Study together'}</h2>
      <small>{active?(paused?'On break':goal===STOPWATCH?'Stopwatch':goal+' min goal'):open?(config!.until>=ALWAYS?'Open until the host closes it':'Closes '+new Date(config!.until).toLocaleString()):banned?'Your access was removed.':'Entry is currently unavailable.'}</small>
      {owner&&config&&<LibraryOwner config={config} run={run} bans={access.bans}/>}
      {!open&&<button onClick={access.retry}>Check access again</button>}
      {open&&!session&&<button onClick={()=>{setDraft(minutes);edit(true)}}>{minutes===STOPWATCH?'Stopwatch':minutes+' min'} · Change timer</button>}
      {open&&<button className="primary" disabled={!device&&clock===undefined} onClick={()=>join(true)}><Video size={18}/>{session?'Open Google Meet':'Start & join Google Meet'} ↗</button>}
      {open&&!session&&<button disabled={!device&&clock===undefined} onClick={()=>join(false)}><Headphones size={17}/> Study without video</button>}
      {active&&<>
        <div className="line"><button disabled={!ready} onClick={()=>local?persist({...local,pause:changePause(local.pause,session,Date.now())}):run(()=>togglePause(uid,session))}>{paused?'Resume':'Pause'}</button>
        <button disabled={!ready} onClick={end}>End &amp; save</button></div>
        {(rows[uid]||sharing)?<button onClick={hide}>Hide my timer</button>:open&&<button onClick={()=>share(true)}>Share timer</button>}
      </>}
      {open&&<small>Starting shares your timer and account ID with members. Meet shows your Google profile. Stop your timer here after leaving.</small>}
      {!device&&joined>0&&code&&<button onClick={()=>run(async()=>say(await syncAttendance(me,'publicLibrary',code,joined)))}>Sync completed Meet visits</button>}
      {(message||access.error)&&<p role="status">{message||access.error}</p>}
    </section>
    {open&&<section className="reader-list">
      <h3>Shared timers · {seats.length}</h3>
      {!device&&<small>{displayTime(tally(clock,0,now).daily)} saved today</small>}
      {!seats.length&&<p>No shared timers yet. Take the first seat.</p>}
      {seats.map(s=><div key={s.id} className="reader">
        <span>{s.id===uid?'You':'Reader '+s.id.slice(-6)} {s.paused?'· Break':''}</span>
        <strong>{clockText(s.value)}</strong>
        {owner&&s.id!==uid&&<button onClick={()=>{if(confirm('Remove and block this reader from STREAK Library? Remove them in Meet separately.'))void run(()=>blockReader(s.id))}}>Ban</button>}
      </div>)}
      <small>Self-timed sessions · Listings expire after 6 hours without a change.</small>
    </section>}
    {options&&<Drawer name="Library timer" close={()=>edit(false)}>
      <DurationPicker value={draft} choose={setDraft}/>
      <button className="primary" disabled={!draft} onClick={()=>{setMinutes(draft);edit(false)}}>Done</button>
    </Drawer>}
  </div>;
}
