const React = require('react'), assert = require('node:assert/strict'), fs = require('fs');
const src = fs.readFileSync('src/social/Library.tsx', 'utf8');
// Mount the library with mocked presence and timers. Run with node --import tsx tests/solo-presence.test.cjs
const code = require('esbuild').transformSync(src.slice(src.indexOf('function Inside(')), { loader: 'tsx' }).code;
async function test(n, hidden, hybrid=false) {
    let liveSeats=0;
    let writes = 0, subs = [], effects = [], ticks = [];
    const ctx = {
        React, ...React, useRecord:()=>null,groupTimer:()=>({done:false,paused:false}),STOPWATCH:52560000,Thread:()=>null, MeetStudy:()=>null, realtimeEnabled:hybrid, useLiveGroup:()=>hybrid?{}:null, useLiveRows:()=>[],
        presence:()=>{liveSeats++;return ()=>{}},  videoId: () => '', ref: () => null, useRows: path => { if (path)
            subs.push(path); return []; }, limit: () => { }, orderBy: () => { }, useTime: Date.now, roundAt: () => null, activeSeats: () => [], ClubBoard: () => null, Access: () => { throw Error('access mounted'); }, useEffect: f => effects.push(f), privacyStats: () => ({ total: -1, streak: -1 }), document: { hidden, addEventListener() { }, removeEventListener() { } }, window: { addEventListener() { }, removeEventListener() { } }, setInterval: f => ticks.push(f), clearInterval() { }, stamp: Date.now, setDoc: async () => { writes++; }, deleteDoc: async () => { }
    };
    const Inside = Function(...Object.keys(ctx), code + ';return Inside')(...Object.values(ctx));
    require('react-dom/server').renderToStaticMarkup(React.createElement(Inside, { group: { members: ['me', 'other'].slice(0, n), title: 'Math', host: 'me', id: 'math', mode: 'Discussion', video: '' }, me: { uid: 'me' }, friends: [], blocked: [] }));
    // Simulate one hour at the 45-second presence interval.
    const cleanup = effects.map(f => f());
    for (let i = 0; i < 80; i++) {
        await new Promise(r => setImmediate(r));
        ticks.forEach(f => f());
    }
    cleanup.forEach(f => f?.());
    assert.equal(subs.includes('connectGroups/math/seats'), n === 2 && !hybrid);
    assert.equal(subs.includes('connectGroups/math/chat'),!hybrid);
    assert.equal(liveSeats,hybrid&&n===2?1:0);
    assert.equal(writes, n === 1 || hybrid || hidden ? 0 : 81);
    console.log({ n, hidden, hybrid, writes });
}
(async () => { await test(1, false); await test(2, true); await test(2, false); await test(1,false,true); await test(2,false,true); })();
