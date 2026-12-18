import React,{useEffect,useState} from 'react';
import {collection,query,where,onSnapshot} from 'firebase/firestore';
import {auth,db} from '../lib/firebase';
import {useAuth} from '../lib/AuthContext';
import {useNavigate} from 'react-router';
import {Bell} from 'lucide-react';
const pref=(uid:string)=>'request-alert:'+uid;
const enabled=(uid:string)=>!!uid&&localStorage.getItem(pref(uid))==='on'&&'Notification' in window&&Notification.permission==='granted';
export function Permissions({uid}:{uid:string}){
  const nav=useNavigate();
  const [on,set]=useState(enabled(uid)),[error,warn]=useState('');
  const [visible,show]=useState(localStorage.getItem('desk:'+uid)!=='off');
  const [stats,share]=useState(localStorage.getItem('stats:'+uid)==='on');
  async function toggle(){
    try{
      if(!on){
        if(!('Notification' in window))return warn('Browser alerts unavailable. Check Requests in Connect.');
        if(await Notification.requestPermission()!=='granted')return warn('Allow notifications in your browser’s site settings.');
      }
      localStorage.setItem(pref(uid),on?'off':'on');
      set(!on);warn('');window.dispatchEvent(new Event('connect-pref'));
    }catch{warn('Alerts unavailable on this device.')}
  }
  return <section className="rounded-3xl border border-white/10 p-4 bg-neutral-900 text-white">
    <h2 className="font-semibold text-base mb-2">Permissions</h2>
    <button role="switch" aria-checked={on} onClick={toggle} className="flex w-full items-center gap-3 text-sm py-2">
      <Bell size={17}/> Friend request alerts
      <span style={{marginLeft:'auto',background:on?'#f3af80':'#464648',padding:3,width:40,borderRadius:22}}><span style={{display:'block',marginLeft:on?16:0,borderRadius:20,background:'white',width:18,height:18}}/></span>
    </button>
    <p className="text-xs text-neutral-400" role="status">{error||'On this device while STREAK is running. Only friends can message you.'}</p>
    <button className="text-sm text-orange-200 pt-4" onClick={()=>nav('/social?requests=1')}>Review friend requests →</button>
    <h2 className="font-semibold text-base mt-5 mb-2">Group privacy</h2>
    <label className="flex justify-between py-2 text-sm">Show study status<input type="checkbox" checked={visible} onChange={e=>{show(e.target.checked);localStorage.setItem('desk:'+uid,e.target.checked?'on':'off')}}/></label>
    <label className="flex justify-between py-2 text-sm">Share time and streak<input type="checkbox" disabled={!visible} checked={visible&&stats} onChange={e=>{share(e.target.checked);localStorage.setItem('stats:'+uid,e.target.checked?'on':'off')}}/></label>
    <small>Applies when you next open a group on this device.</small>
    <button className="block text-sm text-orange-200 pt-3" onClick={()=>nav('/social?blocked=1')}>Blocked accounts →</button>
  </section>
}
export function RequestAlerts(){
  const {user,authState}=useAuth(),uid=authState==='authenticated'?user?.uid:'';
  const [rev,bump]=useState(0);
  useEffect(()=>{
    const refresh=()=>bump(n=>n+1);
    const storage=(e:StorageEvent)=>{if(uid&&e.key===pref(uid))refresh()};
    addEventListener('storage',storage);addEventListener('connect-pref',refresh);
    return ()=>{removeEventListener('storage',storage);removeEventListener('connect-pref',refresh)};
  },[uid]);
  useEffect(()=>{
    if(!uid||!enabled(uid))return;
    let live=true;
    const stop=onSnapshot(query(collection(db,'friend_requests'),where('receiverUid','==',uid),where('status','==','pending')),{includeMetadataChanges:true},snap=>{
      if(!live||snap.metadata.fromCache||auth.currentUser?.uid!==uid||!enabled(uid))return;
      const key='notified:'+uid;
      const latest=Math.max(0,...snap.docs.map(d=>d.data().createdAt?.toMillis?.()||0));
      if(latest<=Number(localStorage.getItem(key)||0))return;
      const options={tag:'connect-request',body:'Tap to review your friend requests.',data:{type:'connect-request'}};
      void (async()=>{
        const sw=await navigator.serviceWorker?.getRegistration();
        if(!live||!enabled(uid)||auth.currentUser?.uid!==uid)return;
        if(sw?.active)await sw.showNotification('STREAK · New request',options);
        else {const n=new Notification('STREAK · New request',options);n.onclick=()=>{window.focus();location.assign('/social?requests=1')}}
        localStorage.setItem(key,String(latest));
      })().catch(()=>{});
    },()=>{});
    return ()=>{live=false;stop()};
  },[uid,rev]);
  return null;
}
