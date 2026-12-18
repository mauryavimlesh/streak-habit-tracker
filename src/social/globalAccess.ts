import {useEffect,useState} from 'react';
import {getDatabase,ref,get,onValue,query,orderByChild,limitToLast,set,remove,update,serverTimestamp} from 'firebase/database';
import {app} from '../lib/firebase';
import {meetCode} from './meetTime';

export const ALWAYS=4102444800000;
const root=()=>getDatabase(app,'https://gen-lang-client-0220339798-default-rtdb.asia-southeast1.firebasedatabase.app');
const node=(path:string)=>ref(root(),'library/'+path);
export type Config={code:string;until:number};
export type Seat={at:number;minutes:number;paused:boolean;seconds:number};
export const saveConfig=(code:string,until:number)=>{
  const clean=meetCode(code);
  if(!clean||!Number.isSafeInteger(until)||until<0)throw Error('Check the Meet code and end time.');
  return set(node('config'),{code:clean,until});
};
export const blockReader=(id:string)=>update(ref(root(),'library'),{['bans/'+id]:true,['seats/'+id]:null});
export const unblockReader=(id:string)=>remove(node('bans/'+id));
export const clearSeat=(id:string)=>remove(node('seats/'+id));
export const publishSeat=(id:string,seconds:number,minutes:number,paused:boolean)=>
  set(node('seats/'+id),{seconds,minutes,paused,at:serverTimestamp()});

export function useGlobalAccess(uid:string,now:number){
  const [owner,admin]=useState(false);
  const [bans,list]=useState<string[]>([]);
  const [banned,deny]=useState<boolean>();
  const [config,configure]=useState<Config|null>();
  const [rows,load]=useState<Record<string,Seat>>({});
  const [visible,show]=useState(!document.hidden);
  const [error,warn]=useState('');
  const [retry,refresh]=useState(0);
  useEffect(()=>{
    if(!uid)return;
    let alive=true;
    const onShow=()=>show(!document.hidden);
    document.addEventListener('visibilitychange',onShow);
    warn('');admin(false);configure(undefined);deny(undefined);
    get(node('admin')).then(()=>{if(alive)admin(true)}).catch(()=>{});
    const stop=onValue(node('bans/'+uid),s=>deny(s.exists()),()=>warn('Could not check access.'));
    return ()=>{alive=false;stop();document.removeEventListener('visibilitychange',onShow)};
  },[uid,retry]);
  useEffect(()=>{
    if(banned!==false&&!owner)return;
    return onValue(node('config'),s=>configure(s.val()),()=>configure(null));
  },[banned,owner,retry]);
  useEffect(()=>{
    if(owner)return onValue(node('bans'),s=>list(Object.keys(s.val()||{})));
  },[owner]);
  const open=!!config&&config.until>now&&!!meetCode(config.code)&&banned===false;
  useEffect(()=>{
    load({});
    if(!open||!visible)return;
    return onValue(query(node('seats'),orderByChild('at'),limitToLast(100)),s=>load(s.val()||{}),()=>warn('Shared timers unavailable.'));
  },[open,visible,retry]);
  return {owner,bans,banned,config,open,rows,error,retry:()=>refresh(i=>i+1)};
}
