import React,{useState,useEffect} from 'react';
import {cached,drafts,checkIn,keyOf,type Entry,type Draft} from '../lib/OfflineStudyStore';
import {getTodayDateKey} from '../lib/dateUtils';
import {isCloudSyncableUser} from '../lib/authUtils';

export function PersonalToday({uid}:{uid:string;key?:string}){
  const [items,setItems]=useState<Entry[]>([]);
  const [pending,setPending]=useState<Draft[]>([]);
  const [error,warn]=useState('');
  const [busy,wait]=useState(true);
  const [day,today]=useState(getTodayDateKey());
  useEffect(()=>{
    let active=true;
    const timer=setInterval(()=>today(getTodayDateKey()),60000);
    Promise.all([cached(uid),drafts(uid)]).then(([rows,changes])=>{
      if(!active||!isCloudSyncableUser(uid))return;
      setItems((rows||[]).filter(r=>r.day===day));setPending(changes);
    }).catch(()=>{if(active)warn('Device storage unavailable.')}).finally(()=>{if(active)wait(false)});
    return ()=>{active=false;clearInterval(timer)};
  },[uid,day]);
  async function mark(e:Entry){
    if(!isCloudSyncableUser(uid)||e.day!==getTodayDateKey())return;
    wait(true);
    try{await checkIn(uid,e);setPending(await drafts(uid));warn('')}
    catch{warn('Could not save. Check available device storage.')}
    finally{wait(false)}
  }
  if(!isCloudSyncableUser(uid))return null;
  return <section className="mx-auto max-w-md rounded-3xl border border-white/10 bg-neutral-950 p-4 text-white my-4">
    <h2 className="text-xl font-semibold">Today · Offline</h2>
    <p role="status" className="text-sm my-3 text-orange-200">{error|| (pending.length?pending.length+' saved on this device · Sync pending':'Complete a habit or task on this device. Sync resumes on Home.')}</p>
    {!items.length&&!busy&&!error&&<small>Open Home online once today to cache your list.</small>}
    {items.map(e=>{
      const queued=pending.some(d=>d.key===keyOf(e));
      return <button key={keyOf(e)} className="w-full flex justify-between gap-2 py-3 text-left border-t border-white/10" disabled={busy||queued||e.done} onClick={()=>mark(e)}>
        <span className="min-w-0 break-words">{e.title}<small className="block text-neutral-400">{e.kind}{e.target>1?' · '+e.target:''}</small></span>
        <span className="shrink-0 text-orange-300">{queued?'Saved ✓':e.done?'Done ✓':'Complete'}</span>
      </button>
    })}
  </section>
}
