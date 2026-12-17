export const modes = ['Silent','Discussion','Pomodoro'] as const;
export function activeSeats<T extends {id:string;at?:{toMillis:()=>number};status?:string}>(
  seats:T[],members:string[],blocked:string[],now:number
){
  return seats.filter(p=>members.includes(p.id)&&!blocked.includes(p.id)&&p.status!=='Away'
    && !!p.at && now-p.at.toMillis()<95000);
}
export function privacyStats(share:boolean,total:number,streak:number){
  return share ? {total,streak} : {total:-1,streak:-1};
}
export function validPeer(own:string,other:string,session:string,remote:string){
  return own!==other && !!session && !!remote && session!==remote;
}

// Reserved prefixes distinguish low-bandwidth seats without publishing device info.
export function callId(uuid:string,voice:boolean){
  return (voice?'a0-':'b0-')+uuid.slice(3);
}
export function voiceOnly(session:string){return session.startsWith('a0-')}
export function roundAt(start:number,now:number){
  if(!start||now<start||now>=start+1800000)return null;
  const focus=now<start+1500000;
  const end=start+(focus?1500000:1800000);
  return {focus,end,seconds:Math.ceil((end-now)/1000)};
}
export function countdown(seconds:number){
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
export function watchOffset(start:number,now:number){
  return start?Math.max(0,Math.min(86400,Math.floor((now-start)/1000))):0;
}
