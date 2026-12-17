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
  },err=>{setGroups([]);setError(true);props.fail(err)}),[me.uid]);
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
    <RequestAccess me={me} run={run} groups={groups}/>
    {groups.map(g=><button key={g.id} className="lib-row" onClick={()=>select(g.id)}>
      <span>{g.title}<small>{g.mode} · {g.members.length} members {g.video?'· YouTube':''}</small></span><span>Join<small>Without video</small></span></button>)}
    <details open={!groups.length}><summary>＋ Create a private library</summary>
      <input placeholder="Group name" aria-label="Group name" maxLength={48} value={title} onChange={e=>name(e.target.value)}/>
      <div className="lib-actions">{modes.map(m=><button key={m} aria-pressed={m===mode} onClick={()=>choose(m)}>{m}</button>)}</div>
      <details><summary>Add YouTube video (optional)</summary>
      <input placeholder="YouTube live or video link (optional)" aria-label="YouTube URL" value={url} onChange={e=>change(e.target.value)}/>
      </details>
      {video===null&&<p>Enter a valid YouTube link or clear it to continue without video.</p>}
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
  const multiplayer=g.members.length>1;
  const [manage,manageOpen]=useState(false);
  const now=useTime();
  const host=g.host===me.uid;
  const admins=useRows(base+'/admins',stop);
  const metadata=useRows(base+'/board',stop);
  const transport=useLiveGroup(g,me.uid,admins,stop);
  const realtimeEnabled=transport!==null;
  const live=transport||null;
  const channel='live/'+g.id;
  const [archive,showArchive]=useState(false);
  const oldSeats=useRows(!realtimeEnabled&&multiplayer?base+'/seats':'',stop);
  const oldChat=useRows(!realtimeEnabled||archive?base+'/chat':'',stop,orderBy('at','desc'),limit(60));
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
  const chatTitle=React.useRef<HTMLHeadingElement>(null);
  const [media,setMedia]=useState(false);
  const [visible,setVisible]=useState(true);

  
  
  const subject='Library '+g.id;
  const running=clock?.started?.toMillis();
  const mine=running && clock?.subject===subject;
  const seconds=mine?Math.max(0,clock!.minutes*60-Math.floor((now-running)/1000)):0;
  const busy=mine&&seconds>0;
  // No server presence traffic until a second member is admitted.
  const here=multiplayer?activeSeats<Row>(seats,g.members,blocked,now):visible?[{
    id:me.uid,handle:me.handle,status:busy?'Studying':'Break',call,
    ...privacyStats(shared,clock?.total||0,shared?calculateGlobalHabitStreak(readLocalHabits(),readLocalLogs()).currentStreak:0)
  } as Row]:[];
  const endFocus=()=>run(async()=>{
    const n=await finish(me,running,Date.now());
    setJoined(0);
    showRecap('Session complete · '+displayTime(n)+' saved · '+here.length+' here');
  });
  const roundOver=!!joined&&now>=joined;

  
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
    if(mine && (!seconds||roundOver))void endFocus();
  },[mine,seconds===0,roundOver]);
  if(privateError)return <button onClick={back}>Group sync paused · Back to groups</button>;
  if(realtimeEnabled&&!live)return <button onClick={back}>Connecting securely… · Back to groups</button>;
  return <section className="library">
    <button onClick={back}>‹ All groups</button>
    <h2>{g.title}</h2>
    <small>{live?'Realtime connected':'Firestore mode'}</small>

    <small>{host?'You own this group. Add friends in Members & privacy.':'Your stats start private.'}</small>
    <p>{g.mode} · {here.length} here · {g.members.length}/12 members</p>
    <small>Joining shares your handle and focus status. Members can read group history, including after joining later.</small>
    {!!recap&&<article role="status">{recap}</article>}
    <div className="lib-actions">
      <button className="primary" disabled={!!running&&!mine} onClick={()=>mine?endFocus():run(async()=>{setJoined(0);showRecap('');await start(me,'',g.mode==='Pomodoro'?25:50,subject)})}>
        {mine?'Stop · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):running?'Timer active elsewhere':'Start focus · '+(g.mode==='Pomodoro'?25:50)+' min'}</button>
      <button disabled={!visible} aria-pressed={shared} onClick={()=>share(!shared)}>{shared?'Hide stats':'Share stats'}</button>
    </div>
    <small>Sharing shows lifetime focus time and your habit streak. Your timer keeps running if you leave.</small>
    <div className="lib-actions">
      <button onClick={()=>{chatTitle.current?.focus({preventScroll:true});chatTitle.current?.scrollIntoView({block:'center'})}}>Group chat</button>
      <button aria-expanded={media} onClick={()=>{
        if(media){dial('');play('')}
        setMedia(!media)
      }}>{media?'Back to study only':'Calls & video'}</button>
    </div>
    {!media&&<small role="status">Study only · No camera or mic needed. Start focus to log your time.</small>}
    {media&&<>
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
    {here.filter(p=>p.id===selectedDesk).map(p=><article key={p.id}>@{p.handle} · {p.total<0?'Stats private':displayTime(p.total)+' focused · '+p.streak+' day streak'}</article>)}
    <button onClick={()=>{if(visible){dial('');share(false)}setVisible(!visible)}}>{visible?(call?'Go invisible · leave call':'Hide my desk'):'Show my desk'}</button>
    {!visible&&<small>Desk hidden. Messages and previously shared profiles remain visible.</small>}
    <ClubBoard live={live} {...{base,group:g,me,fail:stop,run,clock,blocked,now,board,manager}} startRound={(minutes:number)=>run(async()=>{
      if(!synced?.focus)return;
      await start(me,'',minutes,subject);setJoined(synced.end);showRecap('');
    })}/>
    {here.map(p=><details key={p.id}><summary>@{p.handle} · {p.status}</summary>
      <p>{p.total<0?'Stats private':displayTime(p.total)+' focused · '+p.streak+' day habit streak'}</p>
      {p.id!==me.uid&&<div className="lib-actions">
        <button onClick={()=>run(()=>setDoc(ref('users/'+me.uid+'/blocked/'+p.id),{handle:p.handle,at:stamp()}),'Hidden for you. Shared group history is still visible to members.')}>Block for me</button>
        <button onClick={()=>run(()=>addDoc(collection(db,'studyReports'),{by:me.uid,target:p.id,reason:'Group conduct '+g.id,at:stamp()}),'Report sent')}>Report</button>
      </div>}
    </details>)}
    <details onToggle={e=>manageOpen(e.currentTarget.open)}><summary>Members & privacy</summary>
      {host&&<>
        {manage&&<Access base={base} group={g} run={run} fail={stop} friends={friends}/>}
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
    <h3 ref={chatTitle} tabIndex={-1}>{media&&g.video?'Watch together · Streak comments':'Group chat'}</h3>
    <small>Latest 60 messages · visible to group members</small>
    {live&&<button onClick={()=>showArchive(!archive)}>{archive?'Hide previous chat':'Show previous Firestore chat (last 60)'}</button>}
    <form className="lib-actions" onSubmit={e=>{e.preventDefault();const body=message.trim();if(body)void run(async()=>{
      await send(body);write('');
    })}}>
      <input aria-label="Message" maxLength={500} value={message} placeholder="Write a message" onChange={e=>write(e.target.value)}/>
      <button disabled={!message.trim()}>Send</button>
    </form>
    <div role="log" className="lib-chat">{chat.filter(m=>!blocked.includes(m.by)).map(m=><article key={m.id}>
      <button onClick={()=>write('@'+m.handle+' ')} aria-label={'Reply to '+m.handle}><strong>@{m.handle}</strong></button> · {m.at?.toDate().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}
      <p>{m.body}</p>
      <div className="lib-actions">
        {['👏','🔥','☕'].map(emoji=><button key={emoji} aria-label={'React '+emoji+' to '+m.handle} onClick={()=>run(()=>send('@'+m.handle+' '+emoji))}>{emoji}</button>)}
        {manager&&<button onClick={()=>run(()=>setDoc(ref(base+'/board/pin'),{body:('@'+m.handle+' · '+m.body).slice(0,500),at:stamp()}))}>Pin</button>}
        {m.by!==me.uid&&<button onClick={()=>run(()=>addDoc(collection(db,'studyReports'),{by:me.uid,target:m.by,reason:'Group message '+g.id+' / '+m.id,at:stamp()}),'Reported')}>Report</button>}
      </div>
      {(host||m.by===me.uid)&&<button onClick={()=>run(()=>live&&m.realtime?deleteLive(live,channel,m.id):deleteDoc(ref(base+'/chat/'+m.id)))}>Delete</button>}
    </article>)}</div>
  </section>
}
