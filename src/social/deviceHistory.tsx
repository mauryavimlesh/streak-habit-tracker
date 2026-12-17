import React,{useEffect,useState} from 'react';
import {duration} from './core';

type Visit={owner:string;started:number;ended:number;seconds:number;subject:string};
function database(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('streak-device-focus',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('visits',{keyPath:['owner','started']});

    };
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}
export async function recordLocal(owner:string,started:number,seconds:number,subject:string){
  if(!owner||!Number.isFinite(started)||!Number.isFinite(seconds)||seconds<1)return;
  const db=await database();
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction('visits','readwrite');
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      tx.objectStore('visits').put({owner,started,seconds:Math.floor(seconds),subject,ended:Date.now()});
    });
    window.dispatchEvent(new Event('streak-local-visit'));
  }finally{db.close()}
}
export function DeviceHistory({owner}:{owner:string}){
  const [rows,set]=useState<Visit[]>([]);
  const [issue,warn]=useState(false);
  useEffect(()=>{
    let current=true;
    const load=async()=>{
      try{
        const db=await database();
        const tx=db.transaction('visits','readonly');
        const req=tx.objectStore('visits').openCursor(IDBKeyRange.bound([owner,0],[owner,Number.MAX_SAFE_INTEGER]),'prev');
        const visits:Visit[]=[];
        req.onsuccess=()=>{
          const cursor=req.result;
          if(!current)return;
          if(cursor&&visits.length<30){visits.push(cursor.value);cursor.continue()}
          else {set(visits);warn(false)}
        };
        req.onerror=()=>current&&warn(true);
        db.close();
      }catch{if(current)warn(true)}
    };
    void load();
    window.addEventListener('streak-local-visit',load);
    return ()=>{current=false;window.removeEventListener('streak-local-visit',load)};
  },[owner]);
  return <details className="my-4 rounded-2xl bg-white/5 p-4">
    <summary>On this device · Recent sessions</summary>
    <small>Last 30 sessions in this browser. No cloud sync or XP.</small>
    {issue?<p>Local history unavailable.</p>:rows.filter(v=>v.owner===owner).map(v=>
      <p key={v.started}>{new Date(v.started).toLocaleString()} · {v.subject} · {duration(v.seconds*1000)}</p>)}
  </details>;
}
