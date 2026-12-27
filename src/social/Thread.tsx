import {observeBatch,isQuotaPaused,tripQuotaBreaker} from '../lib/readBudget';
import React,{useState,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,Send,Video,Ellipsis,Plus} from 'lucide-react';
import {addDoc,collection,deleteDoc,getDocs,limit,onSnapshot,orderBy,query} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {ref,stamp} from './cloud';
import {MeetJoin} from './MeetJoin';
import {meetCode} from './meetTime';
import {Avatar,type Row} from './ui';

export function pathFor(uid:string,peer:string){
  const [a,b]=[uid,peer].sort();
  return 'direct/'+a+'/peers/'+b+'/messages';
}
export function Direct({uid,peer,back,profile}:{uid:string;peer:Row;back:()=>void;profile:()=>void}){
  const path=pathFor(uid,peer.friendUid);
  const [messages,set]=useState<Row[]>([]),[error,warn]=useState('');
  useEffect(()=>{
    const measure=observeBatch(uid,'Inbox');
    return onSnapshot(query(collection(db,path),orderBy('at','desc'),limit(40)),{includeMetadataChanges:true},snap=>{
    measure(snap);
    if(!snap.metadata.fromCache||snap.metadata.hasPendingWrites||!snap.empty)set(snap.docs.map(d=>({...d.data(),id:d.id})));
  },()=>{set([]);warn('Chat unavailable. Check your connection and friendship.')});},[path]);
  return <Thread uid={uid} name={'@'+peer.friendUsername} subtitle="Direct message" back={back} profile={profile}
    rows={messages} error={error} remove={m=>deleteDoc(ref(path+'/'+m.id))}
    send={async body=>{await addDoc(collection(db,path),{by:uid,body,at:stamp()})}}/>;
}
type Props={infoOpen?:(on:boolean)=>void;draft?:{current:string};uid:string;name:string;subtitle:string;back:()=>void;profile?:()=>void;rows:Row[];send:(body:string)=>Promise<unknown>;error?:string;tools?:React.ReactNode;video?:React.ReactNode;bar?:React.ReactNode;extra?:(m:Row)=>React.ReactNode;remove?:(m:Row)=>Promise<void>};
export function Thread({infoOpen,draft,uid,name,subtitle,back,profile,rows,send,tools,video,bar,extra,remove,error}:Props){
  const [page,change]=useState(''),[text,setText]=useState(draft?.current||''),[busy,wait]=useState(false),[issue,warn]=useState(''),[action,select]=useState('');
  const edit=(value:string)=>{if(draft)draft.current=value;setText(value)};
  useEffect(()=>{infoOpen?.(page==='info')},[page,infoOpen]);
  const shell=useRef<HTMLElement>(null);
  useEffect(()=>{
    const viewport=window.visualViewport;
    const resize=()=>{if(viewport&&shell.current){shell.current.style.height=viewport.height+'px';shell.current.style.top=viewport.offsetTop+'px'}};
    resize();viewport?.addEventListener('resize',resize);viewport?.addEventListener('scroll',resize);
    return ()=>{viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize)};
  },[]);
  const box=useRef<HTMLDivElement>(null);
  useEffect(()=>{const old=document.body.style.overflow;document.body.style.overflow='hidden';return ()=>{document.body.style.overflow=old}},[]);
  useEffect(()=>{if(box.current)box.current.scrollTop=box.current.scrollHeight},[rows[0]?.id,page]);
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(page)change('');else back()}};
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[page,back]);
  const toggle=(key:string)=>change(p=>p===key?'':key);
  async function submit(){
    const body=text.trim();
    if(!body||busy)return;
    wait(true);warn('');
    try{await send(body);edit('');select('')}catch{warn('Could not send. Your draft is still here.')}finally{wait(false)}
  }
  return createPortal(<section ref={shell} className="study thread" aria-label={name}>
    <header><button aria-label="Back" onClick={()=>page?change(''):back()}><ArrowLeft/></button>
      <button className="thread-title" onClick={profile||(()=>toggle('info'))}><Avatar name={name.replace(/^@/,'')}/><span>{name}<small>{subtitle}</small></span></button>
      <button aria-label="Video and Meet" onClick={()=>toggle('video')}><Video/></button>
      <button aria-label="Details" onClick={profile||(()=>toggle('info'))}><Ellipsis/></button>
    </header>
    {!page&&bar}
    <div className="library thread-tools" hidden={!page}>
      <h3>{page==='info'?'Group details':'Study call'}</h3>
      <div hidden={page!=='info'}>{tools}</div>
      <div hidden={page!=='video'}>{video||<MeetJoin share={async code=>{try{await send('https://meet.google.com/'+code);change('')}catch{warn('Link not sent')}}}/>}</div>
    </div>
    {!page&&<div ref={box} className="messages" role="log">
      {!rows.length&&!error&&<div className="quiet-chat"><strong>{name}</strong><small>Send the first message or share a Meet link.</small></div>}
      {rows.slice().reverse().map(m=>{
        const code=meetCode(String(m.body||''));
        return <article key={m.id} data-own={m.by===uid}>
          <button className="bubble" onClick={()=>select(action===m.id?'':m.id)}>
            {m.by!==uid&&m.handle&&<strong>@{m.handle}</strong>}
            {code?'Google Meet':String(m.body||'')} <time>{m.at?.toDate?.().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})||'Sending…'}</time>
          </button>
          {code&&<a target="_blank" rel="noopener noreferrer" href={'https://meet.google.com/'+code}>Join Meet ↗</a>}
          {action===m.id&&<div className="bubble-actions">
            <button onClick={()=>{edit((m.handle?'@'+m.handle+' ':'')+'“'+String(m.body).slice(0,48)+'” ');select('')}}>Reply</button>
            {extra?.(m)}
            {remove&&m.by===uid&&<button onClick={()=>remove(m).catch(()=>warn('Could not delete'))}>Delete</button>}
          </div>}
        </article>
      })}
    </div>}
    {(issue||error)&&<small role="alert">{issue||error}</small>}
    {!page&&<form className="composer" onSubmit={e=>{e.preventDefault();void submit()}}>
      <button type="button" aria-label="Share Meet link" onClick={()=>toggle('video')}><Plus/></button>
      <input aria-label="Message" autoComplete="off" maxLength={500} placeholder="Message" value={text} disabled={busy} onChange={e=>edit(e.target.value)}/>
      <button aria-label="Send" disabled={!text.trim()||busy||!!error}><Send size={18}/></button>
    </form>}
  </section>,document.body);
}

// One-shot TTL-cached conversation preview (zero persistent background listeners per friend).
const PREVIEW_TTL_MS = 10 * 60 * 1000;
function readCachedPreview(path: string): { at: number; data: Row | null } | null {
  try {
    const raw = localStorage.getItem('streak.dmPreview.' + path);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function saveCachedPreview(path: string, data: Row | null) {
  try {
    localStorage.setItem('streak.dmPreview.' + path, JSON.stringify({ at: Date.now(), data }));
  } catch {}
}

export function Preview({uid,peer,label}:{uid:string;peer:string;label:string}){
  const el=useRef<HTMLElement>(null);
  const path=pathFor(uid,peer);
  const [last,set]=useState<Row|null>(()=>readCachedPreview(path)?.data||null);
  useEffect(()=>{
    const node=el.current;
    if(!node||!('IntersectionObserver' in window))return;
    let cancelled=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting||document.hidden||isQuotaPaused())return;
      const cached=readCachedPreview(path);
      if(cached && Date.now()-cached.at < PREVIEW_TTL_MS){
        set(cached.data);
        observer.disconnect();
        return;
      }
      clearTimeout(timer);
      timer=setTimeout(async()=>{
        if(cancelled||isQuotaPaused())return;
        try{
          const snap=await getDocs(query(collection(db,path),orderBy('at','desc'),limit(1)));
          if(cancelled)return;
          observeBatch(uid,'Inbox')(snap);
          const m=snap.docs[0];
          const data=m?{...m.data(),id:m.id}:null;
          saveCachedPreview(path,data);
          set(data);
        }catch(err:any){
          if(String(err?.code||'').includes('resource-exhausted'))tripQuotaBreaker();
        }
        observer.disconnect();
      },450);
    });
    observer.observe(node);
    return ()=>{cancelled=true;clearTimeout(timer);observer.disconnect()};
  },[path]);
  return <small ref={el}>{last?(last.by===uid?'You · ':'')+(meetCode(String(last.body))?'Google Meet':String(last.body)):label}</small>
}
