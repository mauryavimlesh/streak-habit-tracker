import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import handler from '../api/connect-live';

async function request(method:string,url:string,token=''){
  const req={method,url,headers:{authorization:token}};
  const res={statusCode:0,setHeader(){},end(){}};
  await handler(req as any,res as any);
  return res.statusCode;
}
delete process.env.STREAK_RTDB_URL;
delete process.env.FIREBASE_SERVICE_ACCOUNT;
assert.equal(await request('GET','/'),200);
assert.equal(await request('POST','/'),200);
process.env.FIREBASE_SERVICE_ACCOUNT='test-only';
process.env.STREAK_RTDB_URL='https://untrusted.invalid';
assert.equal(await request('POST','/'),503);
process.env.STREAK_RTDB_URL='https://gen-lang-client-0220339798-default-rtdb.asia-southeast1.firebasedatabase.app';
process.env.FIREBASE_SERVICE_ACCOUNT='test-only';
assert.equal(await request('POST','/?group=../other'),400);
assert.equal(await request('POST','/?group=abc'),401);
const rules=JSON.parse(readFileSync('database.rules.json','utf8')).rules;
assert.equal(rules['.read'],false);
assert.equal(rules['.write'],false);
assert.equal(rules.access,undefined);
for(const resource of Object.values<any>(rules.live.$group)){
  assert.match(resource['.read'],/until.*> now/);
  for(const [key,value] of Object.entries<any>(resource)){
    if(!key.startsWith('$'))continue;
    assert.match(value['.write'],/until.*> now/);
    assert.equal(value.$other['.validate'],false);
  }
}
console.log('Bridge request guards and rule structure passed');
