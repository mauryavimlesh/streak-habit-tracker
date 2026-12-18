import {collection,doc,getDocs,limit,query,runTransaction,serverTimestamp,where} from 'firebase/firestore';
import {db} from './firebase';
import {isCloudSyncableUser} from './authUtils';
import {drafts,acknowledge,type Draft} from './OfflineStudyStore';
import {clearHabitCaches} from './habitService';

// Absolute completion, never toggle or increment. A retry cannot grant duplicate XP.
async function complete(d:Draft){
  const uid=d.uid,habit=d.kind==='habit';
  const current=()=>{if(!isCloudSyncableUser(uid))throw Error('Account changed')};
  current();
  const source=doc(db,habit?'habits':'tasks',d.id);
  const existing=habit?await getDocs(query(collection(db,'habit_logs'),where('userId','==',uid),
    where('habitId','==',d.id),where('date','==',d.day),limit(1))):null;
  current();
  const target=existing?.docs[0]?.ref??doc(db,'habit_logs','offline_'+d.revision);
  await runTransaction(db,async tx=>{
    current();
    const row=(await tx.get(source)).data();
    if(!row||row.userId!==uid||row.archived||row.isArchived)throw Error('Item unavailable');
    if(!habit){
      if(row.date!==d.day)throw Error('Task rescheduled');
      if(!row.completed)tx.update(source,{completed:true,...(row.targetQuantity>0?{progressQuantity:row.targetQuantity}:{}),updatedAt:serverTimestamp()});
      return;
    }
    const log=await tx.get(target);
    current();
    if(log.exists()&&log.data().status==='completed')return;
    if(existing?.size&&!log.exists())throw Error('Log was deleted');
    const goal=row.targetValue||1;
    tx.set(target,{userId:uid,habitId:d.id,date:d.day,status:'completed',
      progressValue:Math.max(log.data()?.progressValue||0,goal,row.minimumTarget||0),
      targetValue:goal,minimumTarget:row.minimumTarget||goal,targetUnit:row.targetUnit||'',
      completedAt:new Date(d.at).toISOString(),updatedAt:serverTimestamp(),
      ...(!log.exists()?{createdAt:serverTimestamp()}:{})},{merge:true});
  },{maxAttempts:2});
  if(habit)clearHabitCaches();
}
const jobs=new Map<string,Promise<number>>();
export function flush(uid:string){
  const job=jobs.get(uid);
  if(job)return job;
  const next=(async()=>{
    let count=0;
    for(const d of await drafts(uid)){
      try{await complete(d);await acknowledge(d);count++}
      catch(e:any){if(!['permission-denied','not-found'].includes(e.code)&&!['Item unavailable','Task rescheduled','Log was deleted'].includes(e.message))break}
    }
    return count;
  })().finally(()=>jobs.delete(uid));
  jobs.set(uid,next);
  return next;
}
