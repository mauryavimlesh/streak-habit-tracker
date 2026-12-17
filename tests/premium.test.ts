import assert from 'node:assert/strict';
import { historyGrid, dailyEntries, strength } from '../src/premium/history';
import { changePause, pauseTime } from '../src/social/pause';
const date='2026-01-01';
const grid=historyGrid(date,10);
assert.equal(grid.length,70);
assert.deepEqual(grid.slice(-7),['2025-12-29','2025-12-30','2025-12-31',date,'','','']);
assert.equal(historyGrid(date,20,1).at(-1),'2025-08-17');
const habit:any={id:'h',targetValue:30,minimumTarget:20};
const log:any={habitId:'h',date,progressValue:20};
assert.equal(strength(habit,log),2);
assert.equal(strength(habit,{...log,targetValue:20,minimumTarget:15}),3);
assert.equal(strength(habit,{...log,progressValue:5}),1);
const days=dailyEntries(habit,[log,{...log,progressValue:3},{...log,habitId:'other'},{...log,date:'2026-01-02'}],date);
assert.equal(days.size,1);
assert.equal(days.get(date)?.progressValue,20);
const p=changePause(undefined,100,500);
assert.equal(pauseTime(p,100,2500),2000);
const resumed=changePause(p,100,2800);
assert.equal(pauseTime(resumed,100,6000),2300);
assert.equal(pauseTime(changePause(resumed,100,7000),100,7500),2800);
assert.equal(pauseTime(p,101,4000),0);
console.log('Habit history and timer checks passed');

import { rankScores } from '../src/social/rankings';
const scores = [
  {id:'1',handle:'me',group:'science',india:true,xp:50,total:30},
  {id:'2',handle:'friend',group:'science',xp:40,total:60},
  {id:'3',handle:'hidden',india:true,xp:150,total:150},
  {id:'4',handle:'student',india:true,xp:100,total:2},
];
const board = (scope:string, period='App XP', uid='1') =>
  rankScores(scores,uid,['2'],['3'],scope,period,Date.now()).map(r=>r.handle);
assert.deepEqual(board('Global'),['student','me','friend']);
assert.deepEqual(board('Friends'),['me','friend']);
assert.deepEqual(board('India'),['student','me']);
assert.deepEqual(board('College'),['me','friend']);
assert.deepEqual(board('College','App XP','unknown'),[]);
assert.deepEqual(board('Global','All time'),['friend','me','student']);
console.log('Ranking visibility, opt-in groups and XP ordering passed');
