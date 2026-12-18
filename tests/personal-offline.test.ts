import assert from 'node:assert/strict';
import {personalRows,keyOf,acknowledge,drafts,checkIn,snapshot,cached} from '../src/lib/OfflineStudyStore';
const day='2026-12-18',owner='a';
const rows=personalRows(owner,day,[
  {userId:'a',id:'1',name:'Learn'},{userId:'b',id:'2',name:'Private'},{userId:'a',id:'3',archived:true}
] as any,[{userId:'b',habitId:'1',date:day,status:'completed'}],[
  {userId:'a',id:'1',date:day,completed:true,title:'Study'},{userId:'a',id:'2',date:'2026-12-17'},{userId:'b',id:'3',date:day}
] as any);
assert.deepEqual(rows.map(r=>[r.title,r.done]),[['Learn',false],['Study',true]]);
assert.notEqual(keyOf(rows[0]),keyOf(rows[1]));
assert.notEqual(keyOf(rows[0]),keyOf({...rows[0],day:'2026-12-19'}));
// Async model of IndexedDB request-success before transaction-complete.
const stores=new Map<string,Map<string,any>>();
const db={transaction(name:string){
  if(!stores.has(name))stores.set(name,new Map());
  const map=stores.get(name)!;
  const req=(result:any)=>{const r:any={result};queueMicrotask(()=>r.onsuccess?.());return r};
  const tx:any={objectStore:()=>({
    put:(v:any,k:any)=>req(map.set(JSON.stringify(k??[v.uid,v.key]),structuredClone(v))),
    get:(k:any)=>req(map.get(JSON.stringify(k))),
    delete:(k:any)=>map.delete(JSON.stringify(k)),
    index:()=>({getAll:(uid:string)=>req([...map.values()].filter(x=>x.uid===uid))})
  })};
  setTimeout(()=>tx.oncomplete(),0);return tx;
}};
Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){
  const req:any={result:db};queueMicrotask(()=>req.onsuccess());return req;
}}});
await snapshot(owner,rows);
assert.deepEqual(await cached(owner),rows);
assert.equal(await cached('b'),undefined);
await checkIn(owner,rows[0]);
const [first]=await drafts(owner);
await checkIn(owner,rows[0]);
assert.equal((await drafts('b')).length,0);
await acknowledge(first);
const next=await drafts(owner);
assert.equal(next.length,1);
assert.notEqual(next[0].revision,first.revision);
await acknowledge(next[0]);
assert.deepEqual(await drafts(owner),[]);
console.log('Personal snapshots, UID boundaries and stale acknowledgement passed');
