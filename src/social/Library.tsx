import {groupTimer} from './groupTimer';
import {DurationPicker} from './DurationPicker';
import {STOPWATCH,validMinutes} from './flexible';
import {pausePath,togglePause} from './cloud';
import {Drawer,useRecord} from './ui';
import type {Pause} from './pause';
import {observeBatch} from '../lib/readBudget';
import {Thread} from './Thread';
import {useLiveGroup,useLiveRows,postLive,deleteLive,clockLive,presence} from './live';
import {MeetStudy} from './MeetStudy';
import {ClubBoard,Access,RequestAccess,removeMember} from './ClubBoard';
import {callId,watchOffset,roundAt} from './library';
import React,{useState,useEffect} from 'react';
import {addDoc,collection,where,limit,orderBy,arrayUnion,arrayRemove,onSnapshot,query,setDoc,updateDoc,deleteDoc} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {calculateGlobalHabitStreak} from '../lib/habitEngine';
import {readLocalHabits,readLocalLogs} from '../lib/habitService';
import {Identity,ref,stamp,start,finish} from './cloud';
import {Row,Run,useTime,useRows} from './ui';
import {videoId,displayTime} from './core';
import {activeSeats,modes,privacyStats} from './library';
import {Call} from './Call';

type Props={compact?:boolean;creating?:boolean;key?:string;me:Identity;friends:Row[];clock:Row|null|undefined;blocked:string[];run:Run;fail:(e:any)=>void};
export function Library(props:Props){
  const {me,run}=props;
  const [groups,setGroups]=useState<Row[]>([]);
  const [error,setError]=useState('');
  const [selected,select]=useState('');
  const [creating,setCreating]=useState(!!props.creating);
  const [title,name]=useState('');
  const [mode,choose]=useState<string>('Silent');
  const [url,change]=useState('');
  useEffect(()=>{
    const measure=observeBatch(me.uid,'Groups');
    return onSnapshot(query(collection(db,'connectGroups'),where('members','array-contains',me.uid),limit(30)),{includeMetadataChanges:true},snap=>{
    if(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites){
      measure(snap);
      setError('');
      setGroups(snap.docs.map(d=>({...d.data(),id:d.id})));
    }
  },err=>{setGroups([]);setError(err.code==='resource-exhausted'?'Groups paused. Cloud usage limit reached.':'Private groups unavailable. Reopen Groups to retry.');props.fail(err)});},[me.uid]);
  useEffect(()=>{
    const offline=()=>{select('');setGroups([])};
    window.addEventListener('offline',offline);
    return ()=>window.removeEventListener('offline',offline);
  },[]);
  const group=groups.find(g=>g.id===selected);
  const video=videoId(url);
  if(error)return <p role="alert">{error}</p>;
  if(group)return <Inside key={group.id} {...props} group={group} back={()=>select('')}/>;
  const list=groups.map(g=><button key={g.id} className="inbox-row group-item" onClick={()=>select(g.id)}>
    <b className="group-mark">{g.title.slice(0,1).toUpperCase()}</b><span>{g.title}<small>{g.host===me.uid?'Owner · ':''}{g.mode} · {g.members.length} {g.members.length===1?'member':'members'}</small></span><i>›</i></button>);
  if(props.compact)return <div>{list}</div>;
  return <section className="library group-list">
    <div className="lib-actions"><h2>My groups</h2><button onClick={()=>setCreating(!creating)}>{creating?'Cancel':'+ New group'}</button></div>
    {!creating&&<div className="group-stack">{list.length?list:<div className="group-empty"><strong>Your private study circle</strong><small>Create a group or join with an invite.</small></div>}</div>}
    {creating&&<div className="new-circle"><label>Group name<input placeholder="e.g. JEE night shift" aria-label="Group name" maxLength={48} value={title} onChange={e=>name(e.target.value)}/></label>
      <div className="lib-actions">{modes.map(m=><button key={m} aria-pressed={m===mode} onClick={()=>choose(m)}>{m}</button>)}</div>
      <small>{mode==='Silent'?'Quiet study with text chat':mode==='Pomodoro'?'25-minute focus rounds':'Talk through questions together'}</small>
      <details><summary>Add a study video</summary>
      <input placeholder="YouTube live or video link (optional)" aria-label="YouTube URL" value={url} onChange={e=>change(e.target.value)}/>
      </details>
      {video===null&&<p>Enter a valid YouTube link or clear it to continue without video.</p>}
      <button className="primary" disabled={!title.trim()||video===null} onClick={()=>run(async()=>{
        const d=await addDoc(collection(db,'connectGroups'),{title:title.trim(),video,mode,host:me.uid,members:[me.uid],locked:false,added:'',at:stamp()});
        select(d.id);setCreating(false); name('');change('');
      })}>Create group</button>
    </div>}
    {!creating&&<RequestAccess me={me} run={run} groups={groups}/>}
  </section>
}
function Inside({group:g,back,me,run,fail,friends,blocked,clock}:Props&{group:Row;back:()=>void}){
  const base='connectGroups/'+g.id, seat=ref(base+'/seats/'+me.uid);
  const hiddenKey='hideDesk:'+me.uid+':'+g.id;
  const privateKey='privateStats:'+me.uid+':'+g.id;
  const [shared,share]=useState(()=>typeof localStorage!=='undefined'&&!localStorage.getItem(hiddenKey)&&!localStorage.getItem(privateKey)&&localStorage.getItem('desk:'+me.uid)!=='off'&&localStorage.getItem('stats:'+me.uid)==='on'), [call,dial]=useState('');
  const [video,setVideo]=useState(''),[playing,play]=useState('');
  const [privateError,deny]=useState(false);
  const stop=(e:any)=>{deny(true);dial('');fail(e)};
  const multiplayer=g.members.length>1;
  const [manage,manageOpen]=useState(false);
  const [infoOpen,showInfo]=useState(false);
  const now=useTime();
  const host=g.host===me.uid;
  const admins=useRows(base+'/admins',stop);
  const metadata=useRows(base+'/board',stop);
  const transport=useLiveGroup(g,me.uid,admins,stop,!!call);
  const realtimeEnabled=transport!==null;
  const live=transport||null;
  const channel='live/'+g.id;
  const draft=React.useRef('');
  const [archive,showArchive]=useState(false);
  const oldSeats=useRows(!realtimeEnabled&&multiplayer?base+'/seats':'',stop);
  const [older,showOlder]=useState(false);
  const historyPath=!realtimeEnabled||archive?base+'/chat':'';
  const recentChat=useRows(!older?historyPath:'',stop,orderBy('at','desc'),limit(15));
  const extendedChat=useRows(older?historyPath:'',stop,orderBy('at','desc'),limit(60));
  const oldChat=older?extendedChat:recentChat;
  const liveSeats=useLiveRows(live,multiplayer?channel+'/seats':'',stop);
  const liveChat=useLiveRows(live,channel+'/chat',stop);
  const clocks=useLiveRows(live,channel+'/clocks',stop);
  const seats=realtimeEnabled?liveSeats:oldSeats;
  const chat=realtimeEnabled?[...liveChat,...oldChat]:oldChat;
  const board=realtimeEnabled?[...clocks,...metadata.filter(b=>!['round','watch'].includes(b.id))]:metadata;
  const send=async(body:string)=>{
    if(live)return postLive(live,channel,me.uid,me.handle,body);
    if(realtimeEnabled)throw Error('Wait for the live connection.');
    await addDoc(collection(db,base+'/chat'),{by:me.uid,handle:me.handle,body,at:stamp()});
  };
  const manager=host||admins.some(a=>a.id===me.uid);
  const watch=board.find(b=>b.id==='watch'&&b.body===g.video);
  const [offset,seek]=useState(0);
  const [recap,showRecap]=useState('');
  const [quiet,setQuiet]=useState(false);
  const [saved,save]=useState<string[]>(()=>{
    try{return JSON.parse(localStorage.getItem('watch:'+me.uid)||'[]').filter((v:string)=>/^[A-Za-z0-9_-]{11}$/.test(v))}catch{return []}
  });
  const synced=roundAt(board.find(b=>b.id==='round')?.at?.toMillis(),now);
  const [joined,setJoined]=useState(0);
  const [selectedDesk,desk]=useState('');


  const [visible,setVisible]=useState(()=>typeof localStorage==='undefined'||(!localStorage.getItem(hiddenKey)&&localStorage.getItem('desk:'+me.uid)!=='off'));

  
  
  const subject='Library '+g.id;
  const running=clock?.started?.toMillis();
  const mine=!!running && clock?.subject===subject;
  const [minutes,choose]=useState(g.mode==='Pomodoro'?25:50);
  const [picker,configure]=useState(false);
  const [saving,lock]=useState(false);
  const [problem,report]=useState('');
  const pending=React.useRef(false);
  const attempted=React.useRef(0);
  const state=useRecord(mine?pausePath(me.uid):'',stop);
  const ready=clock!==undefined&&(!mine||state!==undefined);
  const timer=groupTimer(mine?running:0,clock?.minutes||0,now,state as unknown as Pause,joined);
  const busy=mine&&ready&&!timer.done&&!timer.paused;
  async function control(job:()=>Promise<unknown>){
    if(pending.current)return;
    pending.current=true;lock(true);report('');
    try{await job()}catch(e:any){
      report(e?.code==='resource-exhausted'?'Cloud limit reached. Session not confirmed.':e?.code?'Could not sync the timer. Try again.':e?.message||'Check your connection.');
      fail(e);
    }finally{pending.current=false;lock(false)}
  }
  function hideStats(){
    share(false);
    try{localStorage.setItem(privateKey,'1')}catch{}
  }
  function toggleDesk(){
    if(visible){dial('');hideStats()}
    try{if(visible)localStorage.setItem(hiddenKey,'1');else localStorage.removeItem(hiddenKey)}catch{}
    setVisible(!visible);
  }
  // No server presence traffic until a second member is admitted.
  const here=multiplayer?activeSeats<Row>(seats,g.members,blocked,now):visible?[{
    id:me.uid,handle:me.handle,status:busy?'Studying':'Break',call,
    ...privacyStats(shared,clock?.total||0,shared?calculateGlobalHabitStreak(readLocalHabits(),readLocalLogs()).currentStreak:0)
  } as Row]:[];
  const endFocus=()=>control(async()=>{
    const n=await finish(me,running,Date.now());
    setJoined(0);
    showRecap(n?displayTime(n)+' saved to Focus history':'Under one minute · no minutes added');
  });


  
  useEffect(()=>{
    if(privateError||!multiplayer)return;
    if(!visible){if(!realtimeEnabled)void deleteDoc(seat).catch(stop);return}
    const data={handle:me.handle,call,status:busy?'Studying':'Break',
      ...privacyStats(shared,clock?.total||0,shared?calculateGlobalHabitStreak(readLocalHabits(),readLocalLogs()).currentStreak:0)};
    if(realtimeEnabled)return live?presence(live,channel+'/seats/'+me.uid,data,!!call,stop):undefined;
    let pending=false,closed=false;
    const beat=()=>{
      if(closed||pending||(!call&&document.hidden)||navigator.onLine===false)return;
      pending=true;
      void setDoc(seat,{...data,at:stamp()}).catch(e=>{if(!closed)stop(e)}).finally(()=>{pending=false});
    };
    beat();
    const timer=setInterval(beat,45000);
    document.addEventListener('visibilitychange',beat);
    window.addEventListener('online',beat);
    return ()=>{
      closed=true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',beat);
      window.removeEventListener('online',beat);
    };
  },[call,busy,shared,clock?.total,privateError,visible,multiplayer,me.handle,live,realtimeEnabled]);
  useEffect(()=>()=>{if(!realtimeEnabled&&multiplayer)void deleteDoc(seat).catch(()=>{})},[base,multiplayer,realtimeEnabled]);
  useEffect(()=>{
    if(!mine){setJoined(0);return}
    if(ready&&timer.done&&!saving&&attempted.current!==running){
      attempted.current=running;
      void endFocus();
    }
  },[mine,ready,timer.done,running,saving]);
  if(privateError)return <button onClick={back}>Group sync paused · Back to groups</button>;
  if(realtimeEnabled&&!live)return <button onClick={back}>Connecting securely… · Back to groups</button>;
  return <Thread infoOpen={showInfo} draft={draft} name={g.title} uid={me.uid} back={back} subtitle={g.members.length+(g.members.length===1?' member · ':' members · ')+here.length+' here'} rows={chat.filter(m=>!blocked.includes(m.by))} send={send}
    bar={<div className="quick-timer group-focus">
      <div className="group-controls">
        {mine?<><strong role="timer">{ready?timer.text:'…'}</strong>
          {!joined&&!timer.done&&<button disabled={!ready||saving} onClick={()=>control(()=>togglePause(me.uid,running))}>{timer.paused?'Resume':'Pause'}</button>}
          <button className="primary" disabled={!ready||saving} onClick={endFocus}>{saving?'Saving…':'End & save'}</button></>
          :running?<span>Timer active elsewhere</span>:<>
          <button aria-label="Change study duration" onClick={()=>configure(true)}>{minutes===STOPWATCH?'Stopwatch':minutes+' min'} ⌄</button>
          <button className="primary" disabled={!ready||saving} onClick={()=>control(async()=>{
            setJoined(0);showRecap('');await start(me,'',minutes,subject)
          })}>{saving?'Starting…':ready?'Start focus':'Connecting…'}</button></>}
      </div>
      {picker&&<TimeOptions initial={minutes} save={n=>{choose(n);configure(false)}} close={()=>configure(false)}/>}
      {!older&&recentChat.length===15&&<button onClick={()=>showOlder(true)}>Load earlier messages</button>}
      {shared&&visible&&<small>Sharing time & streak</small>}
      {call&&<button onClick={()=>dial('')}>Leave call</button>}
      {(problem||recap)&&<button role="status" onClick={()=>{report('');showRecap('')}}>{problem||recap} ×</button>}
    </div>}
    video={<>
    <MeetStudy send={send} key={me.uid} me={me} group={g} chat={live?liveChat:chat} blocked={blocked} active={!!call}/>


    {!call&&g.mode==='Discussion'&&<button aria-pressed={quiet} onClick={()=>setQuiet(!quiet)}>{quiet?'Audio only · low data':'Use low data · audio only'}</button>}
    {visible&&(call?<Call base={base} uid={me.uid} call={call} seats={here} silent={g.mode!=='Discussion'} leave={()=>dial('')}/>:
      <details><summary>Join library call</summary>
      <p>Mic and camera start off. Direct calls may reveal your IP to peers. Only join with trusted friends. Others can record externally.</p>
      {typeof RTCPeerConnection==='function' && typeof crypto.randomUUID==='function' ?
        <button onClick={()=>dial(callId(crypto.randomUUID(),quiet))}>Join with devices off</button> : <p>Calls need a supported browser. Chat remains available.</p>}</details>)}
    <details><summary>Watch together · {saved.length} saved</summary>
    <small>Saved videos stay on this device. Join at the group position for recorded videos. Livestream timing depends on YouTube.</small>
    {g.video&&<button onClick={()=>{
      const items=saved.includes(g.video)?saved.filter(id=>id!==g.video):[g.video,...saved].slice(0,25);
      localStorage.setItem('watch:'+me.uid,JSON.stringify(items));save(items);
    }}>{saved.includes(g.video)?'Unsave video':'Save video'}</button>}
    {saved.map(id=><div className="lib-actions" key={id}>
      <a href={'https://youtu.be/'+id} rel="noreferrer" target="_blank">{id} ↗</a>
      {host&&<button onClick={()=>run(()=>updateDoc(ref(base),{video:id}))}>Use in group</button>}
      <button onClick={()=>{const items=saved.filter(i=>i!==id);localStorage.setItem('watch:'+me.uid,JSON.stringify(items));save(items)}}>Remove</button>
    </div>)}
    {manager&&g.video&&<button onClick={()=>run(()=>live?clockLive(live,channel,'watch',g.video):setDoc(ref(base+'/board/watch'),{body:g.video,at:stamp()}))}>Start group playback clock</button>}
    {watch&&<button onClick={()=>{seek(watchOffset(watch.at?.toMillis(),now));play(g.video)}}>Sync to group position</button>}
    </details>
    {g.video&&<a href={'https://www.youtube.com/watch?v='+g.video} rel="noopener noreferrer" target="_blank">Open on YouTube ↗</a>}
    {g.video&&(playing===g.video?<iframe style={{width:'100%',aspectRatio:'16/9'}} title="Study with me" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" src={'https://www.youtube-nocookie.com/embed/'+g.video+'?playsinline=1&start='+offset}/>:<button onClick={()=>{seek(watchOffset(watch?.at?.toMillis(),now));play(g.video)}}>▶ Load YouTube video</button>)}
    </>}
    tools={<>

    {live&&<button onClick={()=>showArchive(!archive)}>{archive?'Hide earlier chat':'Show earlier chat'}</button>}
    <div className="club-desks" aria-label="Library desks">
      {g.members.map((uid:string,index:number)=>{
        const peer=here.find(p=>p.id===uid);
        return <button key={uid} disabled={!peer} aria-pressed={selectedDesk===uid} data-state={peer?.status}
          onClick={()=>desk(uid===selectedDesk?'':uid)}>
          <small>Desk {index+1}</small>
          <strong>{peer?'@'+peer.handle:'Reserved'}</strong>
          <small>{peer?.status||'Away'}</small>
        </button>
      })}
    </div>

    {here.filter(p=>p.id===selectedDesk).map(p=><article key={p.id}><strong>@{p.handle} · {p.status}</strong>
      <p>{p.total<0?'Stats private':displayTime(p.total)+' focused · '+p.streak+' day habit streak'}</p>
      {p.id!==me.uid&&<div className="lib-actions">
        <button onClick={()=>run(()=>setDoc(ref('users/'+me.uid+'/blocked/'+p.id),{handle:p.handle,at:stamp()}),'Hidden for you. Shared group history is still visible to members.')}>Block for me</button>
        <button onClick={()=>run(()=>addDoc(collection(db,'studyReports'),{by:me.uid,target:p.id,reason:'Group conduct '+g.id,at:stamp()}),'Report sent')}>Report</button>
      </div>}
    </article>)}
    <div className="desk-controls">
    <button disabled={!visible} aria-pressed={shared} onClick={()=>{if(shared)hideStats();else share(true)}}>{shared?'Hide stats':'Share time & streak'}</button>
    <button onClick={toggleDesk}>{visible?(call?'Go invisible · leave call':'Hide my desk'):'Show my desk'}</button>
    </div>
    {!visible&&<small>Desk hidden. Messages and previously shared profiles remain visible.</small>}
    <ClubBoard visible={infoOpen} live={live} {...{base,group:g,me,fail:stop,run,clock,blocked,now,board,manager}} startRound={(minutes:number)=>control(async()=>{
      if(!ready||running||!synced?.focus)return;
      await start(me,'',minutes,subject);setJoined(synced.end);showRecap('');
    })}/>
    <details onToggle={e=>manageOpen(e.currentTarget.open)}><summary>Members & privacy</summary>
      {host&&<>
        {infoOpen&&manage&&<Access base={base} group={g} run={run} fail={stop} friends={friends}/>}
        <button onClick={()=>run(()=>updateDoc(ref(base),{locked:!g.locked}))}>{g.locked?'Unlock additions':'Lock additions'}</button>
        {friends.filter(f=>!g.members.includes(f.friendUid)&&!g.locked&&g.members.length<12).map(f=>
          <button key={f.id} onClick={()=>run(()=>updateDoc(ref(base),{members:arrayUnion(f.friendUid),added:f.friendUid}))}>＋ Add @{f.friendUsername}</button>)}
        {!friends.length&&<p>Accept a friend request to add members.</p>}
        {g.members.filter((id:string)=>id!==me.uid).map((id:string)=>{
          const label=friends.find(f=>f.friendUid===id)?.friendUsername||seats.find(p=>p.id===id)?.handle||id.slice(-5);
          const admin=admins.some(a=>a.id===id);
          return <article key={id}>@{label}
            <div className="lib-actions">
              <button onClick={()=>run(()=>admin?deleteDoc(ref(base+'/admins/'+id)):setDoc(ref(base+'/admins/'+id),{at:stamp()}))}>{admin?'Revoke admin':'Make admin'}</button>
              <button onClick={()=>run(()=>removeMember(base,id))}>Remove</button>
              <button onClick={()=>{if(confirm('Remove and ban @'+label+' from this group?'))void run(()=>removeMember(base,id,label))}}>Ban</button>
            </div>
          </article>
        })}
        <input aria-label="Replace YouTube link" placeholder="Paste YouTube link" value={video} onChange={e=>setVideo(e.target.value)}/>
        <button disabled={!videoId(video)} onClick={()=>run(()=>updateDoc(ref(base),{video:videoId(video)}))}>Share video</button>
        {g.video&&<button onClick={()=>run(()=>updateDoc(ref(base),{video:''}))}>Remove video</button>}
      </>}
      {!host&&<button onClick={()=>run(async()=>{await removeMember(base,me.uid);back()})}>Leave group permanently</button>}
    </details>
    </>}
    extra={m=><>        {['👏','🔥','☕'].map(emoji=><button key={emoji} aria-label={'React '+emoji+' to '+m.handle} onClick={()=>run(()=>send('@'+m.handle+' '+emoji))}>{emoji}</button>)}
        {manager&&<button onClick={()=>run(()=>setDoc(ref(base+'/board/pin'),{body:('@'+m.handle+' · '+m.body).slice(0,500),at:stamp()}))}>Pin</button>}
        {m.by!==me.uid&&<button onClick={()=>run(()=>addDoc(collection(db,'studyReports'),{by:me.uid,target:m.by,reason:'Group message '+g.id+' / '+m.id,at:stamp()}),'Reported')}>Report</button>}

      {(host||m.by===me.uid)&&<button onClick={()=>run(()=>live&&m.realtime?deleteLive(live,channel,m.id):deleteDoc(ref(base+'/chat/'+m.id)))}>Delete</button>}
</>}/>;
}

function TimeOptions({initial,save,close}:{initial:number;save:(n:number)=>void;close:()=>void}){
  const [value,pick]=useState(initial);
  return <Drawer name="Study time" close={close}>
    <DurationPicker value={value} choose={pick}/>
    <button className="primary wide" disabled={!validMinutes(value)&&value!==STOPWATCH} onClick={()=>save(value)}>Done</button>
  </Drawer>
}
