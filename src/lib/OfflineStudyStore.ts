import type {Habit,HabitLog} from './habitService';
import type {TaskItem} from './taskService';

export type Entry={kind:'task'|'habit';id:string;title:string;day:string;done:boolean;target:number};
export type Draft=Entry & {uid:string;key:string;revision:string;at:number};
export const keyOf=(e:Entry)=>JSON.stringify([e.kind,e.id,e.day]);
export function personalRows(uid:string,day:string,habits:Habit[],logs:HabitLog[],tasks:TaskItem[]):Entry[]{
  const completed=new Set(logs.filter(l=>l.userId===uid&&l.date===day&&l.status==='completed').map(l=>l.habitId));
  return [
    ...habits.filter(h=>h.id&&h.userId===uid&&!h.archived).map(h=>({
      kind:'habit' as const,id:h.id!,title:h.name,day,done:completed.has(h.id!),target:h.targetValue||1
    })),
    ...tasks.filter(t=>t.userId===uid&&t.date===day&&!t.isArchived&&!t.id.startsWith('temp_task_')).map(t=>({
      kind:'task' as const,id:t.id,title:t.title,day,done:t.completed,target:t.targetQuantity||0
    }))
  ];
}
let opened:Promise<IDBDatabase>|undefined;
function open(){
  return opened??=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('streak-personal-v1',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('today');
      req.result.createObjectStore('drafts',{keyPath:['uid','key']}).createIndex('owner','uid');
    };
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}
async function access<T>(name:string,mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>){
  const db=await open();
  return new Promise<T>((resolve,reject)=>{
    const tx=db.transaction(name,mode);
    tx.onabort=()=>reject(tx.error);
    const request=run(tx.objectStore(name));
    tx.oncomplete=()=>resolve(request.result);
  });
}
export const snapshot=(uid:string,rows:Entry[])=>access('today','readwrite',s=>s.put(rows,uid));
export const cached=(uid:string):Promise<Entry[]|undefined>=>access('today','readonly',s=>s.get(uid));
export const drafts=(uid:string):Promise<Draft[]>=>access('drafts','readonly',s=>s.index('owner').getAll(uid));
export function checkIn(uid:string,e:Entry){
  return access('drafts','readwrite',s=>s.put({...e,uid,key:keyOf(e),revision:crypto.randomUUID(),at:Date.now()}));
}
export function acknowledge(d:Draft){
  return access('drafts','readwrite',s=>{
    const key=[d.uid,d.key],request=s.get(key);
    request.onsuccess=()=>{if(request.result?.revision===d.revision)s.delete(key)};
    return request;
  });
}
