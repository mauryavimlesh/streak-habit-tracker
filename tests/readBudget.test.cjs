const assert=require('node:assert/strict');
const {transformSync}=require('esbuild');
const read=name=>require('node:fs').readFileSync('src/'+name,'utf8');
function compile(src,ctx,out){
  const code=transformSync(src.replaceAll('export function','function'),{loader:'ts'}).code;
  return Function(...Object.keys(ctx),code+';return '+out)(...Object.values(ctx));
}
const storage=new Map();
const budget=compile(read('lib/readBudget.ts'),{localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)}},'{fresh,fullStamp,invalidate,observeBatch,readOnce,totals}');
const metadata={fromCache:false,hasPendingWrites:false};
const day='2026-12-19';
const data=Array.from({length:400},(_,i)=>({userId:'a',id:String(i),date:i<3?day:'2026-12-18',title:'Task '+i}));
let local=[],calls=[],off=0;
function open(){
  const s=read('lib/taskService.ts');
  return compile(s.slice(s.indexOf('let taskSnapshotReady'),s.indexOf('// Delete Task (permanently')),{
    ...budget,db:{},collection:()=>null,query:(_, ...f)=>data.filter(row=>f.every(fn=>fn(row))),
    where:(name,_,v)=>row=>row[name]===v,readLocalTasks:()=>local,saveLocalTasks:r=>local=r,
    getTodayDateKey:()=>day,deduplicateTasks:r=>r,isCloudSyncableUser:uid=>uid==='a',
    onSnapshot(rows,options,receive){
      calls.push(rows.length);
      receive({metadata,size:rows.length,docs:rows.map(row=>({id:row.id,data:()=>row}))});
      return ()=>off++;
    }
  },'subscribeToTasks');
}
open()('a',()=>{},day);
const again=open();
again('a',()=>{},day);
assert.equal(local.length,400);
again('a',()=>{});
assert.deepEqual(calls,[400,3,400]);
assert.equal(off,1);
assert.equal(budget.totals('a').Tasks,803);
storage.clear();
open()('a',()=>{},day,true);
assert.equal(calls.at(-1),3);
assert.equal(local.length,400);
assert(!budget.fresh('b','Tasks',day,local));
assert(!budget.fresh('a','Tasks','2026-12-20',local));
const measure=budget.observeBatch('a','Groups');
measure({metadata:{...metadata,fromCache:true},size:200});
measure({metadata,size:5});
measure({metadata,docChanges:()=>[{}]});
assert.equal(budget.totals('a').Groups,6);
async function run(){
  let reads=0;
  const fetch=async()=>{reads++;return {metadata,size:10}};
  await Promise.all(Array.from({length:100},()=>budget.readOnce('a','Habits','all',fetch)));
  assert.equal(reads,1);
  await budget.readOnce('a','Habits','all',fetch);
  assert.equal(reads,2);
  const src=read('social/live.ts');
  const body=src.slice(src.indexOf('export function useLiveGroup'),src.indexOf('export function useLiveRows'));
  for(const inCall of [false,true]){
    let requests=0,runTimer,resume,dispose;
    const document={hidden:false,addEventListener:(_,fn)=>resume=fn,removeEventListener:()=>resume=null};
    const start=compile(body,{
      disabled:false,document,auth:{currentUser:{uid:'a',getIdToken:async()=>''}},
      useEffect:f=>dispose=f(),useState:()=>[undefined,()=>{}],useRef:current=>({current}),app:{},getDatabase:()=>({}),
      setTimeout:f=>runTimer=f,clearTimeout:()=>{},fetch:async()=>{requests++;return {ok:true,status:200,json:async()=>({mode:'realtime',url:'https://gen-lang-client-0220339798-default-rtdb.asia-southeast1.firebasedatabase.app'})}}
    },'useLiveGroup');
    start({id:'one',members:['a']},'a',[],assert.fail,inCall);
    await new Promise(r=>setImmediate(r));
    assert.equal(requests,1);
    document.hidden=true;
    for(let i=0;i<17;i++){const timer=runTimer;runTimer=null;if(timer)await timer()}
    assert.equal(requests,inCall?18:1);
    document.hidden=false;
    resume();resume();
    await new Promise(r=>setImmediate(r));
    assert.equal(requests,inCall?18:2);
    dispose();assert.equal(resume,null);
  }
  console.log('Home, Calendar, read coalescing, hidden groups and calls passed');
}
run().catch(e=>{console.error(e);process.exitCode=1});
