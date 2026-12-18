import React,{useState,useEffect,useRef} from 'react';
import {limit,orderBy,deleteDoc} from 'firebase/firestore';
import {BookOpen,Video} from 'lucide-react';
import type {Props} from './Focus';
import {useTime,useRecord,useRows,Drawer} from './ui';
import {start,finish,togglePause,pausePath,ref} from './cloud';
import {pauseTime,type Pause} from './pause';
import {clockText,STOPWATCH,seatTime} from './flexible';
import {DurationPicker} from './DurationPicker';
import {meetCode} from './meetTime';
import {syncAttendance} from './MeetStudy';
import {tally,displayTime} from './core';

export function PublicLibrary({me,clock,run,fail,blocked}:Props&{blocked:string[]}){
  const now=useTime(), uid=me.uid;
  const [visible,show]=useState(!document.hidden);
  useEffect(()=>{
    const change=()=>show(!document.hidden);
    document.addEventListener('visibilitychange',change);
    return ()=>document.removeEventListener('visibilitychange',change);
  },[]);
  const config=useRecord(uid?'libraryConfig/main':'',fail);
  const code=meetCode(String(config?.code||''));
  const rows=useRows(uid&&visible?'librarySeats':'',fail,orderBy('at','desc'),limit(100));
  const [minutes,setMinutes]=useState(STOPWATCH);
  const [draft,setDraft]=useState(STOPWATCH);
  const [options,open]=useState(false);
  const [named,name]=useState(false);
  const [message,say]=useState('');
  const visit='meet:library:'+uid+':'+code;
  const [joined,mark]=useState(0);
  useEffect(()=>mark(Number(localStorage.getItem(visit)||0)),[visit]);
  const session=clock?.started?.toMillis()||0;
  const active=!!session&&!clock?.room&&clock?.subject==='Live Library';
  const state=useRecord(active?pausePath(uid):'',fail);
  const pause=state as unknown as Pause;
  const paused=pause?.session===session&&!!pause.since;
  const elapsed=Math.max(0,now-session-pauseTime(pause,session,now));
  const end=()=>run(async()=>{
    const saved=await finish(me,session,Date.now());
    say(saved?'Saved '+displayTime(saved)+' to Focus history.':'Under a minute. No study minutes added.');
  });
  const auto=useRef(0);
  useEffect(()=>{
    if(active&&state!==undefined&&!paused&&elapsed>=clock!.minutes*60000+1200&&auto.current!==session){
      auto.current=session;
      void end();
    }
  },[active,state,paused,elapsed,session]);
  function join(video:boolean){
    if(video&&code){
      const at=joined||Date.now();
      window.open('https://meet.google.com/'+code,'_blank','noopener,noreferrer');
      mark(at);localStorage.setItem(visit,String(at));
    }
    if(!session){say('');void run(()=>start(me,'',minutes,'Live Library',false,named?me.handle:''))}
  }
  const seats=rows.flatMap(r=>{
    if(blocked.includes(r.id))return [];
    const seconds=seatTime(now,r.started?.toMillis(),r.at?.toMillis(),r.paused,r.extra,r.minutes);
    return seconds===null?[]:[{...r,seconds,handle:r.handle,paused:r.paused}];
  }).sort((a,b)=>Number(a.paused)-Number(b.paused)||b.seconds-a.seconds);
  if(!uid)return <p>Sign in to join the Live Library.</p>;
  return <>
    <section className="panel" style={{background:'linear-gradient(135deg,#38241d,#171413 85%)'}}>
      <h2><BookOpen size={20}/> Live Library</h2>
      <small>One shared room · {displayTime(tally(clock,0,now).daily)} saved today</small>
      {active ? <>
        <strong style={{fontSize:'2.25rem',fontVariantNumeric:'tabular-nums'}}>{state===undefined?'…':clockText(Math.min(clock!.minutes*60,elapsed/1000))}</strong>
        <small>{paused?'On break':'Focused'} · {clock!.minutes===STOPWATCH?'Stopwatch':clock!.minutes+' min goal'}</small>
        <div className="line">
          <button disabled={state===undefined} onClick={()=>run(()=>togglePause(uid,session))}>{paused?'Resume':'Pause'}</button>
          <button onClick={end}>End &amp; save</button>
        </div>
        {rows.some(r=>r.id===uid)&&<button onClick={()=>run(()=>deleteDoc(ref('librarySeats/'+uid)))}>Hide my timer</button>}
      </> : !session ? <>
        <button onClick={()=>{setDraft(minutes);open(true)}}>{minutes===STOPWATCH?'Stopwatch':minutes+' min'} · Change timer</button>
        {me.handle&&<button aria-pressed={named} onClick={()=>name(!named)}>{named?'✓ Sharing @'+me.handle:'Show my username · Off'}</button>}
        <small>Starting shares your timer and account ID with signed-in users. Your name is optional.</small>
      </> : <p>Finish your current timer before starting another.</p>}
      {code?<button className="primary" disabled={clock===undefined} onClick={()=>join(true)}><Video size={18}/>{session?'Open Google Meet':'Start timer & join Meet'} ↗</button>:<small>{config===undefined?'Checking Meet…':'Waiting for the host’s Meet link.'}</small>}
      {!session&&<button disabled={clock===undefined} onClick={()=>join(false)}>Start silent study</button>}
      {code&&<small>Meet shows your Google profile. End your timer here when you leave.</small>}
      {joined>0&&code&&<button onClick={()=>run(async()=>say(await syncAttendance(me,'publicLibrary',code,joined)))}>Sync completed Meet visits</button>}
      {message&&<p role="status">{message}</p>}
    </section>
    <section className="panel">
      <h3>Shared timers · {seats.length}</h3>
      {!seats.length&&<small>No shared timers yet.</small>}
      {seats.map(s=><div key={s.id} className="line" style={{justifyContent:'space-between',fontVariantNumeric:'tabular-nums'}}>
        <span>{s.id===uid?'You':s.handle?'@'+s.handle:'Reader'} {s.paused?'· Break':''}</span>
        <strong>{clockText(s.seconds)}</strong>
      </div>)}
      <small>STREAK timers run independently of Meet. Listings expire after 6 hours without a timer change.</small>
    </section>
    {options&&<Drawer name="Library timer" close={()=>open(false)}>
      <DurationPicker value={draft} choose={setDraft}/>
      <button className="primary" disabled={!draft} onClick={()=>{setMinutes(draft);open(false)}}>Done</button>
    </Drawer>}
  </>;
}
