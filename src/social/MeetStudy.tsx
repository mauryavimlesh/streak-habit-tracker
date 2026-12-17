import React,{useState} from 'react';
import {GoogleAuthProvider,reauthenticateWithPopup} from 'firebase/auth';
import {addDoc,collection,limit,orderBy,runTransaction,deleteDoc} from 'firebase/firestore';
import {auth,db} from '../lib/firebase';
import {ref,stamp,type Identity} from './cloud';
import {useRows,type Row} from './ui';
import {displayTime} from './core';
import {duration,merged,meetCode,type Span} from './meetTime';

async function authorize(uid:string,create:boolean){
  const user=auth.currentUser;
  const google=user?.providerData.find(p=>p.providerId==='google.com');
  if(!user||user.uid!==uid||!google) throw Error('Use a STREAK account linked to Google for Meet sync.');
  const provider=new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/meetings.space.'+(create?'created':'readonly'));
  const result=await reauthenticateWithPopup(user,provider);
  const token=GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if(!token||auth.currentUser?.uid!==uid) throw Error('Reconnect your Google account.');
  async function request(path:string,body?:object){
    const response=await fetch('https://meet.googleapis.com/v2/'+path,{
      method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)
    });
    if(!response.ok) throw Error(response.status===403?'Meet access unavailable. Check Google permissions or use a link.':'Meet request failed. Please retry later.');
    return response.json();
  }
  async function list(path:string,key:string,filter=''){
    let pageToken='';
    const rows:any[]=[];
    do{
      const params=new URLSearchParams({pageSize:'100'});
      if(filter) params.set('filter',filter);
      if(pageToken) params.set('pageToken',pageToken);
      const data=await request(path+'?'+params);
      rows.push(...(data[key]||[]));
      pageToken=data.nextPageToken;
    }while(pageToken);
    return rows;
  }
  return {request,list,person:'users/'+google.uid};
}

async function syncAttendance(me:Identity,group:string,code:string,since:number){
  if(!meetCode(code)||!since)throw Error('Wait for the group link to save.');
  const {list,person}=await authorize(me.uid,false);
  const records=await list('conferenceRecords','conferenceRecords','space.meeting_code = "'+code+'"');
  let found=0;
  for(const record of records){
    if(Date.parse(record.endTime)<since)continue;
    const participants=await list(record.name+'/participants','participants');
    const spans:Span[]=[];
    for(const p of participants.filter(p=>p.signedinUser?.user===person)){
      const sessions=await list(p.name+'/participantSessions','participantSessions');
      for(const s of sessions)spans.push({start:Math.max(since,Date.parse(s.startTime)),end:Date.parse(s.endTime)});
    }
    if(!merged(spans).length)continue;
    const target=ref('users/'+me.uid+'/meetHistory/'+group+'_'+record.name.split('/').pop());
    await runTransaction(db,async tx=>{
      const previous=(await tx.get(target)).data()?.spans||[];
      const combined=merged([...previous,...spans]);
      if(JSON.stringify(combined)!==JSON.stringify(previous))
        tx.set(target,{spans:combined,end:combined.at(-1)!.end});
    });
    found++;
  }
  return found?'Attendance synced. Overlapping minutes counted once.':'No completed visits yet. Leave Meet, then retry with the same Google account.';
}

const url=(code:string)=>'https://meet.google.com/'+code;
const format=(ms:number)=>displayTime(Math.floor(ms/60000))+' '+Math.floor(ms/1000%60)+'s';
export function MeetStudy({me,group,chat,blocked,active}:{key?:string;me:Identity;group:Row;chat:Row[];blocked:string[];active:boolean}){
  const [input,setInput]=useState(''),[notice,tell]=useState(''),[pending,wait]=useState(false);
  const [open,expand]=useState(false);
  const path='users/'+me.uid+'/meetHistory';
  const history=useRows(open?path:'',()=>tell('Could not load private history.'),orderBy('end','desc'),limit(50));
  const visits=history.filter(h=>h.id.startsWith(group.id+'_'));
  const spans=visits.flatMap(v=>v.spans);
  const link=chat.find(m=>m.by===group.host&&!blocked.includes(m.by)&&meetCode(m.body));
  const code=meetCode(link?.body||'');
  // Preserve the selected visit on this device if chat rolls over mid-call.
  const bookmark='meet:'+me.uid+':'+group.id;
  const [last,remember]=useState<{code:string;since:number}|null>(()=>{
    try{
      const v=JSON.parse(localStorage.getItem(bookmark)||'null');
      return v&&v.code===meetCode(v.code)&&Number.isFinite(v.since)?v:null;
    }catch{return null}
  });
  function markVisit(){
    const visit={code,since:link?.at?.toMillis()};
    if(!visit.since)return;
    remember(visit);
    try{localStorage.setItem(bookmark,JSON.stringify(visit))}catch{tell('Could not save this link on your device.')}
  }
  async function act(task:()=>Promise<string>){
    wait(true);tell('Working…');
    try{tell(await task())}catch(e:any){
      tell(e.code?'Could not complete request. Check Google login, popup permissions and connection.':e.message);
    }finally{wait(false)}
  }
  async function post(value:string){
    const id=meetCode(value);
    if(!id)throw Error('Enter a valid Google Meet link.');
    await addDoc(collection(db,'connectGroups/'+group.id+'/chat'),{by:me.uid,handle:me.handle,body:url(id),at:stamp()});
    setInput('');
    return 'Meet link shared with this group.';
  }
  return <details onToggle={e=>expand(e.currentTarget.open)}>
    <summary>Google Meet · {code?'Join & track':'Study together'}</summary>
    {group.host===me.uid&&<>
      <small>Creating a restricted meeting posts the link in group chat. Admit classmates in Meet. Members can forward links.</small>
      <button disabled={pending} onClick={()=>act(async()=>{
        const api=await authorize(me.uid,true);
        const space=await api.request('spaces',{config:{accessType:'RESTRICTED'}});
        return post(space.meetingUri);
      })}>Create & share Meet</button>
      <div className="lib-actions">
        <input aria-label="Google Meet link" placeholder="Paste an existing Meet link" value={input} onChange={e=>setInput(e.target.value)}/>
        <button disabled={pending||!meetCode(input)} onClick={()=>act(()=>post(input))}>Share link</button>
      </div>
    </>}
    {code?<><p>{code} · Opens Google Meet separately. Use your linked Google account.</p>
      {active?<p>Leave the library call before joining Meet.</p>:<a onClick={markVisit} href={url(code)} target="_blank" rel="noopener noreferrer">Join Google Meet ↗</a>}
      <small>After leaving, sync completed visits since the host shared this link. Google may provide the participant list. Only your own time intervals are saved privately. Attendance is separate from focus time and XP.</small>
      <button disabled={pending||!link?.at} onClick={()=>act(()=>syncAttendance(me,group.id,code,link!.at.toMillis()))}>Sync my attendance</button>
    </>:<p>Waiting for the host to share a Meet link in the last 60 messages.</p>}
    {last&&<div>
      <small>Last link opened on this device · {last.code}</small>
      {last.since!==link?.at?.toMillis()&&<button disabled={pending} onClick={()=>act(()=>syncAttendance(me,group.id,last.code,last.since))}>Sync previous visit</button>}
      <button onClick={()=>{remember(null);try{localStorage.removeItem(bookmark)}catch{tell('Storage unavailable.')}}}>Forget link</button>
    </div>}
    <div role="status">{notice}</div>
    <strong>Today · {format(duration(spans,new Date().setHours(0,0,0,0)))}</strong>
    <small>This group · {format(duration(spans))} across {visits.length} meetings in your last 50 synced meetings</small>
    {visits.map(v=><article key={v.id}>
      <strong>{new Date(v.end).toLocaleDateString()} · {format(duration(v.spans))}</strong>
      {v.spans.map((s:Span)=><small key={s.start}>{new Date(s.start).toLocaleString()} – {new Date(s.end).toLocaleString()}</small>)}
      <button disabled={pending} onClick={()=>{if(confirm('Delete this attendance entry? Sync can restore it.'))void act(async()=>{await deleteDoc(ref(path+'/'+v.id));return 'Entry removed.'})}}>Delete entry</button>
    </article>)}
  </details>;
}
