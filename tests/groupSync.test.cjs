const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const read=name=>readFileSync('src/'+name,'utf8');
const code=(file,begin,end,ctx,output)=>{
 const text=read(file);
 const body=text.slice(text.indexOf(begin),text.indexOf(end,text.indexOf(begin))).replaceAll('export ','');
 return Function(...Object.keys(ctx),require('esbuild').transformSync(body,{loader:'ts'}).code+';return '+output)(...Object.values(ctx));
};
const journal=code('lib/journalService.ts','export function deduplicateJournal','export function readLocalJournal',{},'deduplicateJournal');
const a={date:'today',text:'x'.repeat(40)+'Hello',id:'one'};
assert.equal(journal([a,a,{...a,id:'two',text:'x'.repeat(40)+'World'}]).length,2);
for(const file of ['journal','goal','task'])assert(!read('lib/'+file+'Service.ts').includes('duplicateDocIdsToDelete'));
let current=null,writes=0,chain=Promise.resolve();
const tx={get:async()=>({exists:()=>!!current,data:()=>current}),set:(_,data)=>{writes++;current=data}};
const start=code('social/cloud.ts','export async function start(','// Keep pause',{
 db:{},clockRef:x=>x,stamp:()=>1,runTransaction:(_,fn)=>chain=chain.then(()=>fn(tx))
},'start');
const go=()=>start({uid:'a'},'',45,'Library test');
Promise.allSettled([go(),go()]).then(results=>{
 assert.equal(writes,1);
 assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected']);
 assert.equal(current.minutes,45);
 assert.equal(current.total,0);
}).catch(e=>{console.error(e);process.exitCode=1});
