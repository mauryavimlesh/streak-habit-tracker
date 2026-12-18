const assert = require('node:assert/strict');
const read = path => require('node:fs').readFileSync('src/'+path,'utf8');
const compile = source => require('esbuild').transformSync(source,{loader:'tsx'}).code;

// Simulate repeated notifications from local cache hydration.
for (const [file,handler] of [['pages/Calendar.tsx','onDataUpdated'],['pages/reminders/Reminders.tsx','handleSync'],['pages/Home.tsx','onSleepUpdated'],['pages/Home.tsx','onGoalsUpdated']]) {
  const src=read(file), start=src.indexOf('const '+handler+' =');
  assert(start>=0);
  let calls=0;
  const ctx=Object.fromEntries(['readLocalHabits','readLocalLogs','readLocalGoals','getLocalActivities','readLocalJournal','deduplicateHabits','readLocalReminders','reconcileAlarmsState','setReminders','setHabits','setGoals','setLogs','setActivities','setJournals'].map(k=>[k,()=>{calls++;return []}]));
  const notify=Function(...Object.keys(ctx),compile(src.slice(start,src.indexOf('};',start)+2))+';return '+handler)(...Object.values(ctx));
  for(let i=0;i<100;i++)notify();
  assert(calls>=100);
}
const src=read('social/Focus.tsx'),start=src.lastIndexOf('useEffect(',src.indexOf('const beat ='));
const effect=compile(src.slice(start,src.indexOf('  const stop =',start)));
for(const count of [1,2]){
 let writes=0;
 const ctx={id:'room',room:{},me:{uid:'me'},member:{},people:Array(count),useEffect:f=>f(),person:()=>null,stamp:Date.now,fail:()=>{},updateDoc:async()=>{writes++},document:{hidden:false,addEventListener(){}},setInterval:f=>{for(let i=0;i<90;i++)f()}};
 Function(...Object.keys(ctx),effect)(...Object.values(ctx));
 assert.equal(writes,count===1?0:91);
}
console.log('Cache event and classic room read-budget checks passed');
