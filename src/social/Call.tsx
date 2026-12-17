import React,{useEffect,useRef,useState} from 'react';
import {setDoc,deleteDoc,onSnapshot} from 'firebase/firestore';
import {ref,stamp} from './cloud';
import {Row} from './ui';
import {voiceOnly,validPeer} from './library';

type Device='audio'|'video';
type Props={uid:string;call:string;base:string;silent:boolean;seats:Row[];leave:()=>void};
async function gather(pc:RTCPeerConnection){
  if(pc.iceGatheringState==='complete')return;
  await new Promise<void>(resolve=>{
    const end=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve()};
    const check=()=>{if(pc.iceGatheringState==='complete')end()};
    const timer=setTimeout(end,5000);
    pc.addEventListener('icegatheringstatechange',check);check();
  });
}
export function Call({uid,call,base,seats,silent,leave}:Props){
  const [local]=useState(()=>new MediaStream());
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const [preview,setPreview]=useState<MediaStreamTrack>();
  const [audio,mic]=useState(false),[video,camera]=useState(false);
  const mounted=useRef(false);
  const self=useRef<HTMLVideoElement>(null);
  useEffect(()=>{
    mounted.current=true;
    const stop=()=>{mounted.current=false;local.getTracks().forEach(t=>t.stop())};
    const exit=()=>{stop();leave()};
    window.addEventListener('pagehide',exit);
    return ()=>{stop();window.removeEventListener('pagehide',exit)};
  },[]);
  useEffect(()=>{if(self.current)self.current.srcObject=local},[video,preview]);
  async function toggle(kind:Device){
    if(pending||kind==='audio'&&silent)return;
    const old=local.getTracks().find(t=>t.kind===kind);
    if(old){old.stop();local.removeTrack(old);if(kind==='audio')mic(false);else{camera(false);setPreview(undefined)}return}
    setPending(true);setError('');
    try{
      const stream=await navigator.mediaDevices.getUserMedia(kind==='video'?{video:{width:{ideal:320},height:{ideal:240},frameRate:{ideal:10,max:15}}}:{audio:{echoCancellation:true}});
      const track=stream.getTracks()[0];
      if(!mounted.current){track.stop();return}
      track.onended=()=>{local.removeTrack(track);if(kind==='audio')mic(false);else{camera(false);setPreview(undefined)}};
      local.addTrack(track);
      if(kind==='audio')mic(true);else setPreview(track);
    }catch{setError('Device unavailable. Check browser permissions.')}
    finally{setPending(false)}
  }
  const low=voiceOnly(call);
  const peers=seats.filter(p=>validPeer(uid,p.id,call,p.call));
  return <div>
    <div className="lib-actions">
      {!silent&&<button disabled={pending} aria-pressed={audio} onClick={()=>toggle('audio')}>{audio?'Mute mic':'Enable mic'}</button>}
      {!low&&<button disabled={pending} aria-pressed={video} onClick={()=>toggle('video')}>{preview||video?'Camera off':'Preview camera'}</button>}
      <button onClick={leave}>Leave call</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {(preview||video)&&<video autoPlay playsInline muted ref={self}/>}
    {preview&&<button onClick={()=>{camera(true);setPreview(undefined)}}>Share camera with group</button>}
    {!peers.length&&<small>Waiting for others to join the call</small>}
    {seats.some(s=>s.id===uid&&s.call===call)&&peers.map(peer=>
      <Peer key={peer.id+peer.call} {...{uid,call,base,peer,silent}} audio={audio?local.getAudioTracks()[0]:undefined} video={video?local.getVideoTracks()[0]:undefined}/>)}
  </div>
}
function Peer({uid,call,base,peer,silent,audio,video}:Pick<Props,'uid'|'call'|'base'|'silent'>&{key?:string;peer:Row;audio?:MediaStreamTrack;video?:MediaStreamTrack}){
  const send=useRef<Partial<Record<Device,RTCRtpSender>>>({});
  const tracks=useRef({audio,video});
  tracks.current={audio,video};
  const [remote]=useState(()=>new MediaStream());
  const [state,status]=useState('Connecting');
  const [retry,setRetry]=useState(0);
  const [hidden,hide]=useState(false),[muted,mute]=useState(false),[volume,level]=useState(0.6);
  const media=useRef<HTMLVideoElement>(null);
  const other=peer.id,session=peer.call;
  const audioOnly=voiceOnly(call)||voiceOnly(session);
  const [warning,warn]=useState('');
  async function expand(pip:boolean){
    try{
      if(pip)await media.current!.requestPictureInPicture();
      else await media.current!.requestFullscreen();
    }catch{warn('Video must be playing and supported by this browser.')}
  }
  useEffect(()=>{
    let live=true,received=false;
    const first=uid<other;
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
    const out=ref(base+'/mail/'+other+'/signals/'+call+'_'+session);
    const inbox=ref(base+'/mail/'+uid+'/signals/'+session+'_'+call);
    const failed=()=>{if(live)status('Connection unavailable · both rejoin')};
    if(first)for(const kind of (silent?['video']:audioOnly?['audio']:['audio','video']) as Device[]){
      send.current[kind]=pc.addTransceiver(kind,{direction:'sendrecv'}).sender;
    }
    pc.ontrack=e=>{if(live&&(!silent||e.track.kind==='video')&&(!audioOnly||e.track.kind==='audio'))remote.addTrack(e.track)};
    pc.onconnectionstatechange=()=>{if(live)status(pc.connectionState)};
    async function signal(){
      await pc.setLocalDescription(first?await pc.createOffer():await pc.createAnswer());
      await gather(pc);
      if(!live||!pc.localDescription)return;
      const {sdp,type}=pc.localDescription;
      await setDoc(out,{by:uid,from:call,to:session,type,sdp,at:stamp()});
      if(!live)void deleteDoc(out).catch(()=>{});
    }
    const off=onSnapshot(inbox,doc=>{
      const d=doc.data();
      if(!live||received||!d||d.by!==other||d.to!==call||d.from!==session||d.type!==(first?'answer':'offer'))return;
      received=true;
      void pc.setRemoteDescription({type:d.type,sdp:d.sdp}).then(async()=>{
        if(live&&!first){
          for(const t of pc.getTransceivers()){
            const kind=t.receiver.track.kind as Device;
            if((silent&&kind==='audio')||(audioOnly&&kind==='video')||send.current[kind]){t.direction='inactive';continue}
            t.direction='sendrecv';
            send.current[kind]=t.sender;
            await t.sender.replaceTrack(tracks.current[kind]??null);
          }
          await signal();
        }
        await deleteDoc(inbox);
      }).catch(failed);
    },failed);
    if(first)void signal().catch(failed);
    const timeout=setTimeout(()=>{if(pc.connectionState!=='connected')failed()},24000);
    return ()=>{live=false;off();clearTimeout(timeout);pc.close();send.current={};
      remote.getTracks().forEach(t=>{remote.removeTrack(t);t.stop()});
      void deleteDoc(out).catch(()=>{});
    };
  },[uid,call,other,session,base,silent]);
  useEffect(()=>{
    const failed=()=>status('Media unavailable · rejoin');
    void send.current.audio?.replaceTrack(audio??null).catch(failed);
    void send.current.video?.replaceTrack(video??null).catch(failed);
  },[audio,video]);
  useEffect(()=>{
    const el=media.current!;
    el.srcObject=remote;
    const play=()=>void el.play().catch(()=>setRetry(1));
    if(remote.getTracks().length)play();
    remote.addEventListener('addtrack',play);
    return ()=>{remote.removeEventListener('addtrack',play);el.srcObject=null};
  },[remote]);
  useEffect(()=>{media.current!.volume=Math.min(1,Math.max(0,volume))},[volume]);
  return <article>
    <strong>@{peer.handle}</strong> · {state}
    {audioOnly&&<small>Audio only</small>}
    {warning&&<p role="status">{warning}</p>}
    <video hidden={audioOnly} playsInline autoPlay muted={silent||muted} ref={media} style={{visibility:hidden?'hidden':'visible',height:hidden?0:undefined}}/>
    <div className="lib-actions">
      {!!retry&&<button onClick={()=>media.current?.play().then(()=>setRetry(0)).catch(()=>{})}>Play</button>}
      {!audioOnly&&<>
      {!hidden&&document.fullscreenEnabled&&<button onClick={()=>expand(false)}>Full screen</button>}
      {!hidden&&document.pictureInPictureEnabled&&<button onClick={()=>expand(true)}>Picture in picture</button>}
      <button onClick={()=>{
        if(document.pictureInPictureElement===media.current)void document.exitPictureInPicture().catch(()=>{});
        hide(!hidden)
      }}>{hidden?'Show video':'Hide video'}</button></>}
      {!silent&&<><button onClick={()=>mute(!muted)}>{muted?'Unmute':'Mute for me'}</button>
        <input type="range" min={0} max={1} step={0.05} aria-label={'Volume for '+peer.handle} value={volume} onChange={e=>level(+e.target.value)}/></>}
    </div>
  </article>
}
