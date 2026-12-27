// Counts documents delivered, not Firestore billing. Store only fixed labels and numbers.
type Source='Journal'|'Tasks'|'Habits'|'Habit logs'|'Activities'|'Goals'|'Connect'|'Groups'|'Inbox'|'Rankings';
type Meta={fromCache:boolean;hasPendingWrites:boolean};
type Batch={metadata:Meta;size:number;docChanges:()=>readonly unknown[]};
const dayKey=()=>new Date().toLocaleDateString('en-CA');
const key=(uid:string)=>'streak.readStats.'+uid;
export function totals(uid:string):Record<string,number>{
  try{
    const saved=JSON.parse(localStorage.getItem(key(uid))||'null');
    if(saved?.day===dayKey()&&saved.counts)return saved.counts;
  }catch{}
  return {};
}
export function record(uid:string|undefined,source:Source,n:number){
  if(!uid||n<1)return;
  try{
    const counts=totals(uid);
    counts[source]=(Number(counts[source])||0)+n;
    localStorage.setItem(key(uid),JSON.stringify({day:dayKey(),counts}));
  }catch{}
}
export function observeBatch(uid:string|undefined,source:Source){
  let first=true;
  return (batch:Batch)=>{
    if(batch.metadata.fromCache||batch.metadata.hasPendingWrites)return;
    record(uid,source,first?batch.size:batch.docChanges().length);
    first=false;
  }
}
export function fullStamp(uid:string,source:Source,day:string,meta:Meta){
  if(meta.fromCache||meta.hasPendingWrites)return;
  try{localStorage.setItem('streak.synced.'+source+'.'+uid,day+'|'+Date.now())}catch{}
}
const QUOTA_BREAKER_KEY = 'streak.quotaPausedUntil';

export function isQuotaPaused(): boolean {
  try {
    return Date.now() < Number(localStorage.getItem(QUOTA_BREAKER_KEY) || 0);
  } catch {
    return false;
  }
}

export function tripQuotaBreaker(durationMs = 15 * 60 * 1000): void {
  try {
    localStorage.setItem(QUOTA_BREAKER_KEY, String(Date.now() + durationMs));
  } catch {}
}

export function clearQuotaBreaker(): void {
  try {
    localStorage.removeItem(QUOTA_BREAKER_KEY);
  } catch {}
}

export function fresh(uid:string,source:Source,day:string,rows:{userId?:string}[],ttl=1800000){
  if(!uid||!rows.length||!rows.every(row=>row.userId===uid))return false;
  try{
    const [date,when]=(localStorage.getItem('streak.synced.'+source+'.'+uid)||'').split('|');
    const elapsed=Date.now()-Number(when);
    return date===day&&elapsed>=0&&elapsed<ttl;
  }catch{return false}
}
export function invalidate(uid:string,source:Source){
  try{localStorage.removeItem('streak.synced.'+source+'.'+uid)}catch{}
}

// Concurrent mounts reuse a pending request only. Never retain results after settlement.
const pending=new Map<string,Promise<Batch>>();
export function readOnce<T extends Batch>(uid:string,source:Source,scope:string,fetch:()=>Promise<T>):Promise<T>{
  if(isQuotaPaused()){
    return Promise.reject(Object.assign(new Error('Cloud quota cooldown active'),{code:'resource-exhausted'}));
  }
  const id=JSON.stringify([uid,source,scope]);
  const active=pending.get(id);
  if(active)return active as Promise<T>;
  const work=fetch()
    .then(result=>{clearQuotaBreaker();observeBatch(uid,source)(result);return result})
    .catch(err=>{
      if(String(err?.code||'').includes('resource-exhausted'))tripQuotaBreaker();
      throw err;
    })
    .finally(()=>pending.delete(id));
  pending.set(id,work);
  return work;
}
