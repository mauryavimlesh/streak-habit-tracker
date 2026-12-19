import {clockLive} from './live';
import React,{useState} from 'react';
import {arrayUnion,arrayRemove,deleteDoc,setDoc,writeBatch} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {ref,stamp,Identity} from './cloud';
import {Row,Run,useRows} from './ui';
import {displayTime,periods} from './core';
import {countdown,roundAt} from './library';
import {calculateGlobalHabitStreak} from '../lib/habitEngine';
import {readLocalHabits,readLocalLogs} from '../lib/habitService';

async function hashPass(token:string){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
type IdentityProps={me:Identity;run:Run};
export function RequestAccess({me,run,groups}:IdentityProps&{groups:Row[]}){
  const [entry,update]=useState(()=>{
    const direct=new URLSearchParams(location.hash.slice(1)).get('pass');
    if(direct)return direct;
    try {
      const invite=JSON.parse(sessionStorage.getItem('pendingClubInvite')||'null');
      return invite && Date.now()-invite.time<86400000 ? String(invite.code) : '';
    }catch{return ''}
  });
  const [id,token]=entry.trim().split('.'), valid=/^[A-Za-z0-9]{20}$/.test(id)&&/^[a-f0-9-]{36}$/.test(token||'');
  if(groups.some(g=>g.id===id))return <p>You already belong to this group.</p>;
  return <details open={!!entry}><summary>Join with a code</summary>
    <p>You must be friends with the owner. Your username will be sent for approval.</p>
    <input aria-label="Invitation code" value={entry} placeholder="Paste invite code or link" onChange={e=>update(e.target.value.split('#pass=').pop()||'')}/>
    {entry&&<button onClick={()=>{update('');try{sessionStorage.removeItem('pendingClubInvite')}catch{}}}>Clear invite</button>}
    <button disabled={!valid} onClick={()=>run(async()=>{
      await setDoc(ref('connectGroups/'+id+'/waiting/'+me.uid),{handle:me.handle,at:stamp(),pass:await hashPass(token)});
      update('');try{sessionStorage.removeItem('pendingClubInvite')}catch{}
    },'Request sent. Check Groups after approval.')}>Request to join</button>
  </details>
}
export function Access({base,group,run,fail,friends}:{
  base:string;group:Row;run:Run;fail:(e:any)=>void;friends:Row[]
}){
  const passes=useRows(base+'/passes',fail);
  const waiting=useRows(base+'/waiting',fail);
  const bans=useRows(base+'/bans',fail);
  const [link,save]=useState('');
  const [hash,keep]=useState('');
  const [now,tick]=useState(Date.now);
  React.useEffect(()=>{const t=setInterval(()=>tick(Date.now()),30000);return ()=>clearInterval(t)},[]);
  const alive=(p:Row)=>p.at?.toMillis()+86400000>now;
  return <>
    <p>Owner invites · accepted friends only · 24 hours</p>
    <button disabled={group.locked||group.members.length>=12} onClick={()=>run(async()=>{
      const token=crypto.randomUUID(),id=await hashPass(token);
      await setDoc(ref(base+'/passes/'+id),{at:stamp()});
      keep(id);save(location.origin+'/social?tab=rooms#pass='+group.id+'.'+token);
    })}>Create invite link</button>
    {link&&passes.some(p=>p.id===hash&&alive(p))&&<>
      <input aria-label="Invite link" readOnly value={link} onFocus={e=>e.target.select()}/>
      <button onClick={()=>run(()=>navigator.clipboard.writeText(link),'Link copied')}>Copy invite</button>
    </>}
    {passes.map(p=><button key={p.id} onClick={()=>run(()=>deleteDoc(ref(base+'/passes/'+p.id)))}>{alive(p)?'Revoke':'Clear expired'} · {p.at?.toDate().toLocaleTimeString()}</button>)}
    <h3>Waiting room · {waiting.length}</h3>
    {waiting.map(r=><article key={r.id}>@{r.handle}
      <button disabled={group.locked||group.members.length>=12||!friends.some(f=>f.friendUid===r.id)||!passes.some(p=>p.id===r.pass&&alive(p))}
        onClick={()=>run(()=>{
          const batch=writeBatch(db);
          batch.update(ref(base),{members:arrayUnion(r.id),added:r.id});
          batch.delete(ref(base+'/waiting/'+r.id));return batch.commit()
        })}>Approve</button>
      <button onClick={()=>run(()=>deleteDoc(ref(base+'/waiting/'+r.id)))}>Decline</button>
    </article>)}
    {bans.map(b=><button key={b.id} onClick={()=>run(()=>deleteDoc(ref(base+'/bans/'+b.id)))}>Unban @{b.handle}</button>)}
  </>;
}
export async function removeMember(base:string,uid:string,ban?:string){
  const batch=writeBatch(db);
  batch.update(ref(base),{members:arrayRemove(uid)});
  for(const path of ['admins','progress'])batch.delete(ref(base+'/'+path+'/'+uid));
  if(ban)batch.set(ref(base+'/bans/'+uid),{handle:ban});
  return batch.commit();
}
type Props=IdentityProps&{live:import('firebase/database').Database|null;base:string;group:Row;fail:(e:any)=>void;blocked:string[];clock:Row|null|undefined;now:number;board:Row[];manager:boolean;startRound:(minutes:number)=>void};
export function ClubBoard({visible,live,base,group,fail,run,me,clock,now,board,manager,blocked,startRound}:Props&{visible:boolean}){
  const [expanded,expand]=useState(false);
  const rows=useRows(visible&&expanded?base+'/progress':'',fail);
  const self=rows.find(r=>r.id===me.uid);
  const [text,edit]=useState('');
  const [bio,setBio]=useState('');
  const [date,setDate]=useState('');
  const [hours,setHours]=useState('20');
  const value=(key:string)=>board.find(b=>b.id===key)?.body||'';
  const save=(key:string,body:string)=>run(()=>live&&key==='round'?clockLive(live,'live/'+group.id,key,body):body?setDoc(ref(base+'/board/'+key),{body,at:stamp()}):deleteDoc(ref(base+'/board/'+key)));
  const plan=Date.parse(value('schedule'));
  const goal=Number(value('goal'))||0;
  const week=periods(now).week;
  const members=rows.filter(r=>group.members.includes(r.id)&&!blocked.includes(r.id)).map(r=>{
    const ended=periods(r.ended?.toMillis()||0),current=periods(now);
    return {...r,week:ended.week===week?r.week:0,day:ended.day===current.day?r.day:0,month:ended.month===current.month?r.month:0} as Row;
  }).sort((a,b)=>b.week-a.week);
  const total=members.reduce((n,m)=>n+m.week,0);
  const round=roundAt(board.find(b=>b.id==='round')?.at?.toMillis(),now);
  const progress=ref(base+'/progress/'+me.uid);
  function publish(){
    if(!clock)return;
    return setDoc(progress,{handle:me.handle,at:stamp(),total:clock.total,day:clock.daily,month:clock.monthly,week:clock.weekly,
      ended:clock.ended,streak:calculateGlobalHabitStreak(readLocalHabits(),readLocalLogs()).currentStreak,bio:bio.trim()});
  }
  return <>
    {value('icon')&&<strong className="club-symbol">{value('icon').slice(0,8)}</strong>}
    {value('about')&&<p>{value('about')}</p>}
    {value('news')&&<article><strong>Announcement</strong><p>{value('news')}</p></article>}
    {value('pin')&&<article><strong>Pinned</strong><p>{value('pin')}</p></article>}
    {Number.isFinite(plan)&&<p>{plan>now?'Next session':'Scheduled session'} · {new Date(plan).toLocaleString()}</p>}
    {round&&<article className="club-clock" aria-live="off">
      {round.focus?'Group focus':'Break lounge'}<h2>{countdown(round.seconds)}</h2>
      {round.focus&&!clock?.started&&round.seconds>=60&&<button onClick={()=>startRound(Math.ceil(round.seconds/60))}>Join focus</button>}
      <small>{round.focus?'Shared 25 minute session':'5 minute break · stretch or chat'}</small>
    </article>}
    {manager&&<details><summary>Manage session</summary>
      <button onClick={()=>save('round',round?'':'25/5')}>{round?'Clear group clock':'Start 25/5 together'}</button>
      <div className="lib-actions">{['📚','🌙','☕','🎯','🪴'].map(icon=><button key={icon} aria-label={'Group icon '+icon} onClick={()=>save('icon',icon)}>{icon}</button>)}</div>
      <input type="datetime-local"  aria-label="Session date" value={date} onChange={e=>setDate(e.target.value)}/>
      <button disabled={!(Date.parse(date)>now)} onClick={()=>save('schedule',new Date(date).toISOString())}>Schedule</button>
      {value('schedule')&&<button onClick={()=>save('schedule','')}>Clear schedule</button>}
      <input type="number" min="1" max="2016" aria-label="Weekly hours" value={hours} onChange={e=>setHours(e.target.value)}/>
      <button disabled={!(+hours>=1&&+hours<=2016)} onClick={()=>save('goal',String(+hours))}>Set weekly hours</button>
      <textarea aria-label="Group update" maxLength={450} value={text} placeholder="Announcement or description" onChange={e=>edit(e.target.value)}/>
      <div className="lib-actions">{['news','about'].map(k=><button key={k} disabled={!text.trim()} onClick={()=>save(k,text.trim())}>{k==='news'?'Announce':'Set description'}</button>)}</div>
      <div className="lib-actions">{['about','news','pin','goal'].map(k=>value(k)&&<button key={k} onClick={()=>save(k,'')}>Clear {k}</button>)}</div>
    </details>}
    <details onToggle={e=>expand(e.currentTarget.open)}><summary>Weekly leaderboard{expanded?' · '+displayTime(total):''}{goal?' / '+goal+'h':''}</summary>
      {goal>0&&<progress max={goal*60} value={Math.min(goal*60,total)} aria-label="Weekly progress"/>}
      <small>Shared focus snapshots · Monday UTC. Update after studying. Profiles stay visible to members until removed.</small>
      {members.map((p,i)=><details key={p.id}><summary>#{i+1} @{p.handle} · {displayTime(p.week)}</summary>
        <p>{p.bio}</p><p>Today {displayTime(p.day)} · Month {displayTime(p.month)} · All time {displayTime(p.total)}</p>
        <small>{p.streak} day habit streak · {p.at?.toDate().toLocaleDateString()}</small>
      </details>)}
      <input aria-label="Optional study bio" placeholder="Optional goal or interests" value={bio} maxLength={120} onChange={e=>setBio(e.target.value)}/>
      <button disabled={!clock?.ended} onClick={()=>run(async()=>publish(),'Study profile shared with this group')}>{self?'Update shared profile':'Share focus stats & streak'}</button>
      {!clock?.ended&&<small>Finish a focus session to share.</small>}
      {self&&<button onClick={()=>run(()=>deleteDoc(progress))}>Remove shared profile</button>}
    </details>
  </>;
}
