import {observeBatch,isQuotaPaused,tripQuotaBreaker} from '../lib/readBudget';
import {auth,db} from '../lib/firebase';
import {rankScores} from './rankings';
import { StreakLeaderboardView } from '../premium/StreakLeaderboardView';
import type {LeaderboardEntry,LeaderboardScope} from '../premium/types';
import React, { useState } from 'react';
import { Sprout, Share2, Trophy } from 'lucide-react';
import {collection,query,onSnapshot, deleteDoc, orderBy, limit, updateDoc } from 'firebase/firestore';
import { displayTime, league, periods, tally } from './core';
import { scoreRef, publish } from './cloud';
import { Drawer, Row, useRows, useRecord } from './ui';
import type { Props } from './Focus';
// Reuse one in-memory subscription across quick tab switches. Never persist other users' scores.
type Subscriber={next:(rows:Row[])=>void;fail:(e:any)=>void};
function scoreFeed(uid:string){
  const listeners=new Set<Subscriber>();
  const SCORES_CACHE_KEY = 'streak.scoresCache.v1';
  const SCORES_TTL_MS = 5 * 60 * 1000;
  let rows:Row[]=(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(SCORES_CACHE_KEY)||'null');
      if(saved && Array.isArray(saved.rows) && Date.now()-Number(saved.at||0)<SCORES_TTL_MS)return saved.rows;
    }catch{}
    return [];
  })();
  let expiry:ReturnType<typeof setTimeout>;
  let stop:(()=>void)|undefined;
  let background:ReturnType<typeof setTimeout>;
  let closed=false;
  const pause=()=>{stop?.();stop=undefined};
  const close=()=>{
    if(closed)return;
    closed=true;
    clearTimeout(expiry);
    clearTimeout(background);
    pause(); stopAuth();
    document.removeEventListener('visibilitychange',visibility);
    rows=[]; listeners.clear();
    if(feed?.close===close)feed=undefined;
  };
  const stopAuth=auth.onAuthStateChanged(user=>{if(user?.uid!==uid)close()});
  function visibility(){
    clearTimeout(background);
    if(document.hidden){background=setTimeout(pause,60000);return}
    if(closed||stop||!listeners.size||auth.currentUser?.uid!==uid||isQuotaPaused())return;
    try{
      const saved=JSON.parse(localStorage.getItem(SCORES_CACHE_KEY)||'null');
      if(saved && Array.isArray(saved.rows) && Date.now()-Number(saved.at||0)<SCORES_TTL_MS){
        rows=saved.rows;
        listeners.forEach(l=>l.next(rows));
        return;
      }
    }catch{}
    const measure=observeBatch(uid,'Rankings');
    stop=onSnapshot(query(collection(db,'focusScores'),orderBy('xp','desc'),limit(50)),{includeMetadataChanges:true},snap=>{
      if(auth.currentUser?.uid!==uid||closed)return;
      if(!snap.metadata.fromCache)measure(snap);
      if(snap.metadata.fromCache && snap.empty)return;
      rows=snap.docs.map(doc=>({...doc.data(),id:doc.id}));
      try{localStorage.setItem(SCORES_CACHE_KEY,JSON.stringify({at:Date.now(),rows}))}catch{}
      listeners.forEach(l=>l.next(rows));
    },e=>{
      if(String(e?.code||'').includes('resource-exhausted'))tripQuotaBreaker();
      listeners.forEach(l=>{l.next(rows);l.fail(e)});close();
    });
  }
  document.addEventListener('visibilitychange',visibility);
  return {uid,close,subscribe(listener:Subscriber){
    clearTimeout(expiry);
    listeners.add(listener);
    listener.next(rows);
    visibility();
    return ()=>{
      listeners.delete(listener);
      if(!listeners.size&&feed?.close===close)expiry=setTimeout(close,30000);
    };
  }};
}
let feed:ReturnType<typeof scoreFeed>|undefined;
function useScores(uid:string,fail:(e:any)=>void){
  const [snapshot,set]=useState<{uid:string;rows:Row[]}>();
  React.useEffect(()=>{
    if(!uid)return;
    if(feed?.uid!==uid){feed?.close();feed=scoreFeed(uid)}
    return feed.subscribe({next:rows=>set({uid,rows}),fail});
  },[uid]);
  return snapshot?.uid===uid?snapshot.rows:[];
}
export function Board({
  me,
  clock,
  run,
  fail,
  friends,
  blocked,
}: Props & { friends: Row[]; blocked: string[] }) {
  const [scope, select] = useState(
    new URLSearchParams(location.search).get('scope') === 'friends' ? 'Friends' : 'Global',
  );
  const [entry,inspect]=useState<LeaderboardEntry|null>(null);
  const scopes: Record<LeaderboardScope,string>={global:'Global',friends:'Friends',regional:'India',college:'College'};
  const [period, change] = useState('App XP');
  const rows = useScores(me.uid,fail);
  const mine = rows.find((r) => r.id === me.uid);
  const [country, mark] = useState<boolean>();
  const [group, edit] = useState<string>();
  const [now,refreshTime] = useState(Date.now);
  React.useEffect(() => {
    const t = setInterval(() => refreshTime(Date.now()),60000);
    return () => clearInterval(t);
  },[]);
  const sorted = rankScores(rows, me.uid, friends.map(f => f.friendUid), blocked, scope, period, now);
  const rank = sorted.findIndex((r) => r.id === me.uid);
  return (
    <>
      <StreakLeaderboardView
        entries={sorted.map((r,i)=>({id:r.id,rank:i+1,name:'@'+r.handle,xp:r.value,isCurrentUser:r.id===me.uid}))}
        scope={Object.keys(scopes).find(k=>scopes[k]===scope) as LeaderboardScope}
        regionalLabel="India" onScopeChange={key=>select(scopes[key])}
        timeframes={['App XP','Today','Week','Month','All time'].map(id=>({id,label:id==='App XP'?'App XP · All time':'Focus XP · '+id}))}
        selectedTimeframeId={period} onTimeframeChange={change}
        onFilterClick={()=>document.getElementById('group-options')?.scrollIntoView({block:'center'})}
        onSelectEntry={inspect}/>
      {entry && <Drawer name={entry.name} close={()=>inspect(null)}>
        <h2>#{entry.rank} · {scope}</h2>
        <p>{entry.xp.toLocaleString()} {period==='App XP'?'App XP':'Focus XP · '+period}</p>
      </Drawer>}
      {scope === 'College' && !mine?.group && <p>Join the board and add a shared college code below.</p>}
      {rank >= 0 && (
        <div className="line personal">
          <Trophy />
          Your rank{' '}
          <b>
            #{rank + 1} of {sorted.length}
          </b>
        </div>
      )}
      <section className="panel" id="group-options">
        <h2>{mine ? 'You’re on the board' : 'Join the rankings'}</h2>
        <p>
          Share your handle, app XP and focus totals with signed-in users. App XP comes from your habit
          profile. Focus XP uses timed minutes. Weeks start Monday, UTC.
        </p>
        {mine && (
          <details>
            <summary>Optional groups</summary>
            <p>
              These tags are visible to other members. Use a common college code, never your student ID.
            </p>
            <label>
              <input
                type="checkbox"
                defaultChecked={mine.india}
                onChange={(e) => mark(e.target.checked)}
              />{' '}
              Join the India board
            </label>
            <input
              placeholder="College code (optional)"
              aria-label="College code"
              maxLength={24}
              defaultValue={mine.group || ''}
              onChange={(e) => edit(e.target.value)}
            />
            <button
              onClick={() =>
                run(
                  () =>
                    updateDoc(scoreRef(me.uid), {
                      india: country ?? mine.india ?? false,
                      group: (group ?? mine.group ?? '').trim().toLowerCase(),
                    }),
                  'Groups updated',
                )
              }
            >
              Save groups
            </button>
          </details>
        )}
        <button
          onClick={() =>
            run(
              () => (mine ? deleteDoc(scoreRef(me.uid)) : publish(me)),
              mine ? 'Removed from rankings' : 'Joined rankings',
            )
          }
          className={mine ? '' : 'primary'}
        >
          {mine ? 'Hide my scores' : 'Share my scores'}
        </button>
      </section>

    </>
  );
}
export function Summary({ me, clock, run, fail }: Props) {
  const logs = useRows('users/' + me.uid + '/focusLog', fail, orderBy('ended', 'desc'), limit(100));
  const today = Date.now();
  const stats = tally(clock, 0, today);
  const days = Array.from({ length: 7 }, (_, i) => periods(today - (6 - i) * 86400000).day);
  const totals = days.map((day) =>
    logs
      .filter((r) => r.ended && periods(r.ended.toMillis()).day === day)
      .reduce((sum, l) => sum + l.minutes, 0),
  );
  const best = Math.max(...totals);
  const text =
    'My STREAK week · ' +
    displayTime(stats.weekly) +
    ' focused · ' +
    league(stats.weekly) +
    ' league · ' +
    stats.weekly +
    ' Focus XP';
  return (
    <section className="panel garden">
      <small>THIS WEEK · {league(stats.weekly).toUpperCase()}</small>
      <h2>{displayTime(stats.weekly)} focused</h2>
      <div className="plants">
        {totals.map((m, i) => (
          <div key={i} title={m + ' min'}>
            <small>{m || '–'}</small>
            <div style={{ height: 12 + (40 * m) / (best || 1) }}>
              {m > 0 && <Sprout size={m >= 25 ? 24 : 16} />}
            </div>
            <small>
              {new Date(days[i] * 86400000).toLocaleDateString('en', {
                weekday: 'short',
                timeZone: 'UTC',
              })}
            </small>
          </div>
        ))}
      </div>
      <p>
        Focus garden · Past 7 days, UTC · Last 100 sessions.{' '}
        {best > 0
          ? 'Best day ' + displayTime(best) + '.'
          : 'Complete a minute to grow your first sprout.'}
      </p>
      <button
        onClick={() =>
          run(
            () => (navigator.share ? navigator.share({ text }) : navigator.clipboard.writeText(text)),
            navigator.share ? '' : 'Summary copied',
          )
        }
      >
        <Share2 />
        Share weekly recap
      </button>
      {logs.slice(0, 4).map((l) => (
        <div className="row" key={l.id}>
          <span>{l.subject}</span>
          <b>{displayTime(l.minutes)}</b>
        </div>
      ))}
    </section>
  );
}
