import React, { useState } from 'react';
import { Crown, Sprout, Share2, Trophy } from 'lucide-react';
import { deleteDoc, orderBy, limit, updateDoc } from 'firebase/firestore';
import { points, displayTime, league, periods, tally } from './core';
import { scoreRef, publish } from './cloud';
import { Avatar, Row, useRows, useRecord } from './ui';
import type { Props } from './Focus';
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
  const [period, change] = useState('App XP');
  const rows = useRows('focusScores', fail);
  const mine = rows.find((r) => r.id === me.uid);
  const [country, mark] = useState<boolean>();
  const [group, edit] = useState<string>();
  const now = Date.now();
  const sorted = rows
    .filter(
      (r) =>
        !blocked.includes(r.id) &&
        (scope === 'Global' ||
          (scope === 'Friends' && (r.id === me.uid || friends.some((f) => f.friendUid === r.id))) ||
          (scope === 'India' && r.india === true) ||
          (scope === 'College' && mine?.group && r.group === mine.group)),
    )
    .map((r) => ({ ...r, value: points(r, period, now), handle: r.handle }))
    .sort((a, b) => b.value - a.value || a.handle.localeCompare(b.handle));
  const rank = sorted.findIndex((r) => r.id === me.uid);
  return (
    <>
      <div className="line scopes">
        {['Global', 'Friends', 'India', 'College'].map((s) => (
          <button key={s} aria-pressed={scope === s} onClick={() => select(s)}>
            {s}
          </button>
        ))}
      </div>
      {scope === 'College' && !mine?.group && <p>Join the board and add a shared college code below.</p>}
      <select aria-label="Ranking period" value={period} onChange={(e) => change(e.target.value)}>
        {['App XP', 'Today', 'Week', 'Month', 'All time'].map((s) => (
          <option value={s} key={s}>
            {s === 'App XP' ? 'App XP · All time' : 'Focus XP · ' + s}
          </option>
        ))}
      </select>
      {sorted.length > 0 && (
        <div className="stands">
          {[1, 0, 2].map((i) => {
            const r = sorted[i];
            return r ? (
              <div key={r.id} className={'place p' + i}>
                {i === 0 && <Crown />}
                <Avatar name={r.handle} />
                <small>@{r.handle}</small>
                <b>{r.value.toLocaleString()} XP</b>
                <strong>0{i + 1}</strong>
              </div>
            ) : (
              <div key={i} />
            );
          })}
        </div>
      )}
      {rank >= 0 && (
        <div className="line personal">
          <Trophy />
          Your rank{' '}
          <b>
            #{rank + 1} of {sorted.length}
          </b>
        </div>
      )}
      <section className="panel">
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
      {!sorted.length && <p>No shared scores in this group yet.</p>}
      {sorted.slice(3).map((r, i) => (
        <div className="row" key={r.id}>
          <b>#{i + 4}</b>
          <Avatar name={r.handle} />
          <span>@{r.handle}</span>
          <b>{r.value} XP</b>
        </div>
      ))}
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
