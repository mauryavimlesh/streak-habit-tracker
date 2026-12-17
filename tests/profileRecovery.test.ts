import assert from 'node:assert/strict';
import { observeProfile } from '../src/lib/profileRecovery';

async function run() {
  for (const mode of ['permission-denied','resource-exhausted','timeout','logout','newer','blocked']) {
    const results: string[] = [];
    let ready!: (data: Record<string,string>) => void;
    let fail!: (e: unknown) => void;
    let active = true;
    const stop = observeProfile({
      current: () => active,
      watch: (ok, error) => { ready = ok; fail = error; return () => {}; },
      read: async refresh => {
        results.push(refresh ? 'refresh' : 'read');
        if (mode === 'blocked') throw {code:'permission-denied'};
        return {name:'server'};
      },
      receive: data => results.push(data.name),
      failed: error => results.push(error),
      timeout: 10,
    });
    if (mode === 'timeout') await new Promise(resolve => setTimeout(resolve,25));
    else fail({code:mode});
    if (mode === 'logout') active = false;
    if (mode === 'newer') ready({name:'fresh'});
    await Promise.resolve();
    stop();
    if (mode === 'resource-exhausted') { assert.equal(results.length,1); assert.match(results[0], /usage limit/); }
    else if (mode === 'blocked') assert.match(results[1], /denied/);
    else if (mode === 'logout') assert.deepEqual(results,['read']);
    else assert.deepEqual(results,[mode === 'permission-denied' ? 'refresh' : 'read',mode === 'newer' ? 'fresh' : 'server']);
  }
}
void run();
