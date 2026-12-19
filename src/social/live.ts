import {useState,useEffect,useRef} from 'react';
import {getDatabase,ref,onValue,query,orderByChild,limitToLast,serverTimestamp,push,set,remove,onDisconnect,type Database} from 'firebase/database';
import {Timestamp} from 'firebase/firestore';
import {app,auth} from '../lib/firebase';
import type {Row} from './ui';

// Enable only after rules and the membership bridge are provisioned.
const disabled=import.meta.env.VITE_CONNECT_REALTIME==='false';
export function useLiveGroup(group:Row,uid:string,admins:Row[],fail:(e:any)=>void,inCall=false){
  const calling=useRef(inCall);
  calling.current=inCall;
  const [db,ready]=useState<Database|null|undefined>(disabled?null:undefined);
  const connected=useRef('');
  const roster=group.members.join(',');
  const roles=admins.map(a=>a.id).sort().join(',');
  useEffect(()=>{
    if(disabled)return;
    const key=uid+'/'+group.id;
    const fallback=()=>{
      if(connected.current===key)throw Error('Live session interrupted. Reopen the group to reconnect.');
      ready(null);
    };
    let live=true,timer:ReturnType<typeof setTimeout>;
    let deferred=false;
    const resume=()=>{
      if(live&&deferred&&!document.hidden){
        deferred=false;
        void check();
      }
    };
    const check=async()=>{
      if(!live)return;
      if(document.hidden&&!calling.current){
        deferred=true;
        ready(undefined);
        return;
      }
      try{
        const user=auth.currentUser;
        if(!user||uid!==user.uid)throw Error('Sign in again to use live groups.');
        const result=await fetch('/api/connect-live?group='+encodeURIComponent(group.id),{
          method:'POST',headers:{Authorization:'Bearer '+await user.getIdToken()},signal:AbortSignal.timeout(12000)
        });
        if(!live)return;
        if(result.status>=500||result.status===404){
          fallback();
          return;
        }
        if(!result.ok)throw Error(result.status===403?'Group access denied.':'Live group service unavailable. Reopen the group.');
        const access=await result.json();
        if(!live)return;
        if(access.mode==='firestore'){fallback();return}
        if(access.mode!=='realtime')throw Error('Live groups are not configured.');
        if(access.url!=='https://gen-lang-client-0220339798-default-rtdb.asia-southeast1.firebasedatabase.app')throw Error('Unexpected database.');
        connected.current=key;
        ready(getDatabase(app,access.url));
        timer=setTimeout(check,210000);
      }catch(e:any){
        if(!live)return;
        if(connected.current!==key&&['TimeoutError','AbortError'].includes(e.name))ready(null);
        else fail(e);
      }
    };
    document.addEventListener('visibilitychange',resume);
    void check();
    return ()=>{live=false;clearTimeout(timer);document.removeEventListener('visibilitychange',resume)};
  },[group.id,uid,roster,roles]);
  return db;
}

export function useLiveRows(db:Database|null,path:string,fail:(e:any)=>void){
  const [rows,update]=useState<Row[]>([]);
  useEffect(()=>{
    update([]);
    if(!db||!path)return;
    const source=ref(db,path);
    const chat=path.endsWith('/chat');
    return onValue(chat?query(source,orderByChild('at'),limitToLast(60)):source,snapshot=>{
      const list:Row[]=[];
      snapshot.forEach(child=>{
        const value=child.val();
        list.push({...value,id:child.key,at:Timestamp.fromMillis(value.at),realtime:true});
      });
      update(chat?list.reverse():list);
    },fail);
  },[db,path]);
  return rows;
}
export function postLive(db:Database,base:string,by:string,handle:string,body:string){
  return set(push(ref(db,base+'/chat')),{by,handle,body,at:serverTimestamp()});
}
export function deleteLive(db:Database,base:string,id:string){
  return remove(ref(db,base+'/chat/'+id));
}
export function clockLive(db:Database,base:string,key:string,body:string){
  return set(ref(db,base+'/clocks/'+key),body?{body,at:serverTimestamp()}:null);
}
export function presence(db:Database,path:string,data:object,inCall:boolean,fail:(e:any)=>void){
  const target=ref(db,path);
  let disposed=false,pending=false,connected=false;
  const beat=()=>{
    if(disposed||pending||!connected||(!inCall&&document.hidden))return;
    pending=true;
    void set(target,{...data,at:serverTimestamp()}).catch(e=>{if(!disposed)fail(e)}).finally(()=>{pending=false});
  };
  const off=onValue(ref(db,'.info/connected'),snap=>{
    connected=false;
    if(snap.val()===true){
      void onDisconnect(target).remove().then(()=>{connected=true;beat()}).catch(e=>{if(!disposed)fail(e)});
    }
  });
  const timer=setInterval(beat,45000);
  document.addEventListener('visibilitychange',beat);
  return ()=>{
    disposed=true;off();clearInterval(timer);
    document.removeEventListener('visibilitychange',beat);
    void remove(target).catch(()=>{});
  };
}
