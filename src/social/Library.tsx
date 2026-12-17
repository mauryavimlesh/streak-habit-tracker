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

type Props={key?:string;me:Identity;friends:Row[];clock:Row|null|undefined;blocked:string[];run:Run;fail:(e:any)=>void};
export function Library(props:Props){
  const {me,run}=props;
  const [groups,setGroups]=useState<Row[]>([]);
  const [error,setError]=useState(false);
  const [selected,select]=useState('');
  const [title,name]=useState('');
  const [mode,choose]=useState<string>('Silent');
  const [url,change]=useState('');
  useEffect(()=>onSnapshot(query(collection(db,'connectGroups'),where('members','array-contains',me.uid)),{includeMetadataChanges:true},snap=>{
    if(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites){
      setError(false);
      setGroups(snap.docs.map(d=>({...d.data(),id:d.id})));
    }
  },()=>{setGroups([]);setError(true)}),[me.uid]);
  useEffect(()=>{
    const offline=()=>{select('');setGroups([])};
    window.addEventListener('offline',offline);
    return ()=>window.removeEventListener('offline',offline);
  },[]);
  const group=groups.find(g=>g.id===selected);
  const video=videoId(url);
  if(error)return <p role="alert">Private groups unavailable. Reopen Groups to retry.</p>;
  if(group)return <Inside key={group.id} {...props} group={group} back={()=>select('')}/>;
  return <section className="library">
    <h2>My libraries</h2>
    <p>Private groups · up to 12 people. Join to share your handle and study status. Camera and mic stay off.</p>
    {groups.map(g=><button key={g.id} className="lib-row" onClick={()=>select(g.id)}>
      <span>{g.title}<small>{g.mode} · {g.members.length} members {g.video?'· YouTube':''}</small></span>Join →</button>)}
    <details open={!groups.length}><summary>＋ Create a private library</summary>
      <input placeholder="Group name" aria-label="Group name" maxLength={48} value={title} onChange={e=>name(e.target.value)}/>
      <div className="lib-actions">{modes.map(m=><button key={m} aria-pressed={m===mode} onClick={()=>choose(m)}>{m}</button>)}</div>
      <input placeholder="YouTube live or video link (optional)" aria-label="YouTube URL" value={url} onChange={e=>change(e.target.value)}/>
      {video===null&&<p>Enter a valid HTTPS YouTube link.</p>}
      <button className="primary" disabled={!title.trim()||video===null} onClick={()=>run(async()=>{
        const d=await addDoc(collection(db,'connectGroups'),{title:title.trim(),video,mode,host:me.uid,members:[me.uid],locked:false,added:'',at:stamp()});
        select(d.id); name('');change('');
      })}>Create group</button>
    </details>
  </section>
}
function Inside({group:g,back,me,run,fail,friends,blocked,clock}:Props&{group:Row;back:()=>void}){
  const base='connectGroups/'+g.id, seat=ref(base+'/seats/'+me.uid);
  const [shared,share]=useState(false), [call,dial]=useState(''), [message,write]=useState('');
  const [video,setVideo]=useState(''),[playing,play]=useState('');
  const [privateError,deny]=useState(false);
  const stop=(e:any)=>{deny(true);dial('');fail(e)};
  const seats=useRows(base+'/seats',stop);
  const chat=useRows(base+'/chat',stop,orderBy('at','desc'),limit(60));
  const now=useTime();
  const host=g.host===me.uid;
  const here=activeSeats<Row>(seats,g.members,blocked,now);
  
  
  const subject='Library '+g.id;
  const running=clock?.started?.toMillis();
  const mine=running && clock?.subject===subject;
  const seconds=mine?Math.max(0,clock!.minutes*60-Math.floor((now-running)/1000)):0;
  const busy=mine&&seconds>0;
  useEffect(()=>{
    if(privateError)return;
    const data={handle:me.handle,call,status:busy?'Studying':'Break',
      ...privacyStats(shared,clock?.total||0,shared?calculateGlobalHabitStreak(readLocalHabits(),readLocalLogs()).currentStreak:0)};
    const beat=()=>setDoc(seat,{...data,at:stamp()}).catch(stop);
    void beat();
    const timer=setInterval(beat,45000);
    return ()=>clearInterval(timer);
  },[call,busy,shared,clock?.total,privateError]);
  useEffect(()=>()=>{void deleteDoc(seat).catch(()=>{})},[base]);
  useEffect(()=>{
    if(mine && !seconds)void run(()=>finish(me,running,Date.now()),'Focus saved');
  },[mine,seconds===0]);
  if(privateError)return <button onClick={back}>Connection interrupted · Back to groups</button>;
  return <section className="library">
    <button onClick={back}>‹ All groups</button>
    <h2>{g.title}</h2>
    <small>{host?'You own this group. Add friends in Members & privacy.':'Your stats start private.'}</small>
    <p>{g.mode} · {here.length} here · {g.members.length}/12 members</p>
    <small>Joining shares your handle and focus status. Members can read group history, including after joining later.</small>
    <div className="lib-actions">
      <button className="primary" disabled={!!running&&!mine} onClick={()=>run(()=>mine?finish(me,running,Date.now()):start(me,'',g.mode==='Pomodoro'?25:50,subject))}>
        {mine?'Stop · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):running?'Timer active elsewhere':'Focus · '+(g.mode==='Pomodoro'?25:50)+' min'}</button>
      <button aria-pressed={shared} onClick={()=>share(!shared)}>{shared?'Hide stats':'Share stats'}</button>
    </div>
    <small>Stats include lifetime focus time and your habit streak. Leaving the group screen stops the call, not your timer.</small>
    {here.map(p=><details key={p.id}><summary>@{p.handle} · {p.status}</summary>
      <p>{p.total<0?'Stats private':displayTime(p.total)+' focused · '+p.streak+' day habit streak'}</p>
      {p.id!==me.uid&&<div className="lib-actions">
        <button onClick={()=>run(()=>setDoc(ref('users/'+me.uid+'/blocked/'+p.id),{handle:p.handle,at:stamp()}),'Hidden for you. Shared group history is still visible to members.')}>Block for me</button>
        <button onClick={()=>run(()=>addDoc(collection(db,'studyReports'),{by:me.uid,target:p.id,reason:'Group conduct '+g.id,at:stamp()}),'Report sent')}>Report</button>
      </div>}
    </details>)}
    <details><summary>Members & privacy</summary>
      {host&&<>
        <button onClick={()=>run(()=>updateDoc(ref(base),{locked:!g.locked}))}>{g.locked?'Unlock additions':'Lock additions'}</button>
        {friends.filter(f=>!g.members.includes(f.friendUid)&&!g.locked&&g.members.length<12).map(f=>
          <button key={f.id} onClick={()=>run(()=>updateDoc(ref(base),{members:arrayUnion(f.friendUid),added:f.friendUid}))}>＋ Add @{f.friendUsername}</button>)}
        {!friends.length&&<p>Accept a friend request to add members.</p>}
        {g.members.filter((id:string)=>id!==me.uid).map((id:string)=><button key={id} onClick={()=>run(()=>updateDoc(ref(base),{members:arrayRemove(id)}))}>Remove @{friends.find(f=>f.friendUid===id)?.friendUsername||seats.find(p=>p.id===id)?.handle||id.slice(-5)}</button>)}
        <input aria-label="Replace YouTube link" placeholder="Paste YouTube link" value={video} onChange={e=>setVideo(e.target.value)}/>
        <button disabled={!videoId(video)} onClick={()=>run(()=>updateDoc(ref(base),{video:videoId(video)}))}>Share video</button>
        {g.video&&<button onClick={()=>run(()=>updateDoc(ref(base),{video:''}))}>Remove video</button>}
      </>}
      {!host&&<button onClick={()=>run(async()=>{await updateDoc(ref(base),{members:arrayRemove(me.uid)});back()})}>Leave group permanently</button>}
    </details>
    {call?<Call base={base} uid={me.uid} call={call} seats={here} silent={g.mode!=='Discussion'} leave={()=>dial('')}/>:
      <details><summary>Join library call</summary>
      <p>Mic and camera start off. Direct calls may reveal your IP to peers. Only join with trusted friends. Others can record externally.</p>
      {typeof RTCPeerConnection==='function' && typeof crypto.randomUUID==='function' ?
        <button onClick={()=>dial(crypto.randomUUID())}>Join with devices off</button> : <p>Calls need a supported browser. Chat remains available.</p>}</details>}
    {g.video&&<a href={'https://www.youtube.com/watch?v='+g.video} rel="noopener noreferrer" target="_blank">Open on YouTube ↗</a>}
    {g.video&&(playing===g.video?<iframe style={{width:'100%',aspectRatio:'16/9'}} title="Study with me" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" src={'https://www.youtube-nocookie.com/embed/'+g.video+'?playsinline=1'}/>:<button onClick={()=>play(g.video)}>▶ Load YouTube video</button>)}
    <h3>{g.video?'Watch together · Streak comments':'Group chat'}</h3>
    <small>Last 60 messages shown · saved for all members</small>
    <form className="lib-actions" onSubmit={e=>{e.preventDefault();const body=message.trim();if(body)void run(async()=>{
      await addDoc(collection(db,base+'/chat'),{by:me.uid,at:stamp(),handle:me.handle,body});write('');
    })}}>
      <input aria-label="Message" maxLength={500} value={message} placeholder="Write a message" onChange={e=>write(e.target.value)}/>
      <button disabled={!message.trim()}>Send</button>
    </form>
    <div role="log" className="lib-chat">{chat.filter(m=>!blocked.includes(m.by)).map(m=><article key={m.id}>
      <button onClick={()=>write('@'+m.handle+' ')} aria-label={'Reply to '+m.handle}><strong>@{m.handle}</strong></button> · {m.at?.toDate().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}
      <p>{m.body}</p>{(host||m.by===me.uid)&&<button onClick={()=>run(()=>deleteDoc(ref(base+'/chat/'+m.id)))}>Delete</button>}
    </article>)}</div>
  </section>
}
