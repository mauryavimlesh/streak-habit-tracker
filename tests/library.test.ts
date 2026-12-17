import assert from 'node:assert/strict';
import {activeSeats,privacyStats,validPeer} from '../src/social/library';
const rows=['a','b','c','d','e'].map(id=>({id,at:{toMillis:()=>id==='d'?0:99999},status:id==='e'?'Away':'Studying'}));
assert.deepEqual(activeSeats(rows,['a','b','d','e'],['b'],100000),[rows[0]]);
assert.deepEqual(privacyStats(false,420,12),{total:-1,streak:-1});
assert.deepEqual(privacyStats(true,420,12),{total:420,streak:12});
assert.equal(validPeer('a','b','123',''),false);
assert.equal(validPeer('a','a','123','456'),false);
assert.equal(validPeer('a','b','123','456'),true);

import {videoId} from '../src/social/core';
assert.equal(videoId('youtu.be/abcdefghijk'),'abcdefghijk');
assert.equal(videoId('https://www.youtube-nocookie.com/embed/abcdefghijk'),'abcdefghijk');
assert.equal(videoId('https://someone@youtube.com/watch?v=abcdefghijk'),null);
assert.equal(videoId('https://youtube.com:9000/watch?v=abcdefghijk'),null);
assert.equal(videoId('https://youtu.be/abcdefghijk?x='+'x'.repeat(2048)),null);
assert.equal(videoId('http://youtu.be/abcdefghijk'),null);
