import {useAuth} from '../lib/AuthContext';
import {addDays,parseDateKey,getTodayDateKey} from '../lib/dateUtils';
import {useNavigate} from 'react-router';
import React from 'react';
import { Check, Flame, Plus, CalendarDays, ArrowUpRight, Settings, Search, X } from 'lucide-react';
import { HabitIcon } from './shared';
import type { HeatmapCell, PremiumHabitItem } from './types';
import './streak-premium.css';

export interface StreakHabitsViewProps {
  habits: PremiumHabitItem[];
  busy?: string;
  globalStreak: number;
  title?: string;
  onAddHabit: () => void;
  onSelectHabit: (habit: PremiumHabitItem) => void;
  onToggleCheckIn: (habitId: string) => void;
  dock?: React.ReactNode;
}

function padMiniCells(cells: HeatmapCell[]): HeatmapCell[] {
  const target = 70;
  if (cells.length >= target) return cells.slice(-target);
  const padCount = target - cells.length;
  const padding: HeatmapCell[] = Array.from({ length: padCount }, (_, i) => ({
    date: `empty-${i}`,
    level: 0,
  }));
  return [...padding, ...cells];
}

export function StreakHabitsView({
  habits,
  busy,
  globalStreak,
  title = 'Streak',
  onAddHabit,
  onSelectHabit,
  onToggleCheckIn,
  dock,
}: StreakHabitsViewProps) {
  const completedCount = habits.filter((h) => h.completedToday).length;
  const totalCount = habits.length;

  const {profile, isGuest} = useAuth();
  const go = useNavigate();
  const [search,setSearch] = React.useState(false);
  const [query,setQuery] = React.useState('');
  const [offset,setOffset] = React.useState(0);
  const rawName = profile?.displayName || profile?.name || 'Guest';
  const name = !isGuest ? (rawName.replace(/^Guest\s+/i, '').trim() || 'Explorer') : rawName;
  const visible = habits.filter(h=>h.name.toLowerCase().includes(query.trim().toLowerCase()));
  const today = habits[0]?.recentCells.filter(c=>c.date).at(-1)?.date || getTodayDateKey();
  const week = Array.from({length:7},(_,i)=>{
    const date = addDays(today,i-6-offset);
    const count = habits.filter(h=>date===today ? h.completedToday :
      h.recentCells.some(c=>c.date===date && c.level>1)).length;
    return {date,count,day:parseDateKey(date).toLocaleDateString('en',{weekday:'short'})};
  });
  const total = week.reduce((sum,d)=>sum+d.count,0);
  const max = Math.max(1,...week.map(d=>d.count));
  const percent = Math.round(completedCount*100/Math.max(totalCount,1));
  const isPerfectDay = totalCount > 0 && completedCount === totalCount;
  return (
    <div className="sp-shell copper">
      <header className="cu-row">
        <button className="cu-user" onClick={()=>go('/more')}>
          {profile?.avatarUrl ? <img src={profile.avatarUrl} alt=""/> : <b>{name.slice(0,1).toUpperCase()}</b>}
          <span>{name}<small>{profile?.userName ? '@'+profile.userName : 'My profile'}</small></span>
        </button>
        <button className="cu-icon" aria-label="Search habits" aria-expanded={search}
          onClick={()=>{setSearch(!search);setQuery('')}}>{search?<X/>:<Search/>}</button>
        <button className="cu-icon" aria-label="Settings" onClick={()=>go('/settings')}><Settings/></button>
      </header>
      {search ? <input type="search" autoFocus aria-label="Find a habit" placeholder="Search your habits" value={query}
        onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setQuery('');setSearch(false)}}}/> :
      <>
        <div className="cu-row cu-intro">
          <h1>{title}<br/>Overview</h1>
          <button onClick={onAddHabit} className="cu-add" aria-label="Add new habit"><Plus size={17}/>New habit</button>
        </div>
        <div className="cu-overview-grid">
          <section className="cu-panel" aria-label="Weekly check-ins">
            <div className="cu-row">
              <div><small>{offset?'Previous 7 days':'Last 7 days'}</small><h2>Habit activity</h2></div>
              <button className="cu-icon" aria-label={offset?'Show last 7 days':'Show previous 7 days'} aria-pressed={!!offset}
                onClick={()=>setOffset(offset?0:7)}><CalendarDays/></button>
              <button className="cu-icon" aria-label="Open analytics" onClick={()=>go('/analytics')}><ArrowUpRight/></button>
            </div>
            <div className="cu-row cu-total"><strong>{total}</strong> check-ins
              <span><Flame size={15}/>{globalStreak} day streak</span>
            </div>
            <div className="cu-bars">
              {week.map(({date,count,day})=><div key={date} aria-label={date+' · '+count+' check-ins'}>
                <div className="cu-track"><i style={{height:count?count/max*82+'%':'0%'}}/></div>
                <b>{count}</b>{day}
              </div>)}
            </div>
          </section>
          <section className={`cu-panel cu-progress-panel ${isPerfectDay ? 'cu-perfect-day' : ''}`} aria-label="Today progress">
            <div className="cu-row">
              <div><small>{isPerfectDay ? 'Perfect day' : 'Today'}</small><h2>Daily progress</h2></div>
              <strong>{percent}%</strong>
            </div>
            <div className="cu-meter" role="progressbar" aria-label="Daily completion" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
              <i style={{width:percent+'%'}}/>
            </div>
            <div className="cu-row">
              <small>{completedCount} of {totalCount} done</small>
              <small>{isPerfectDay ? 'All habits completed!' : `${totalCount-completedCount} remaining`}</small>
            </div>
          </section>
        </div>
      </>}
      <div className="cu-row cu-heading"><h2>{search?'Search results':'My habits'}</h2>
        <button className="cu-icon" aria-label="Open planner" onClick={()=>go('/calendar')}><CalendarDays/></button>
      </div>
      {!visible.length && totalCount>0 && <p>No matching habits</p>}
      {habits.length === 0 ? (
        <div
          className="sp-stat-card"
          style={{ alignItems: 'center', textAlign: 'center', padding: '28px 18px', gap: 12 }}
        >
          <p style={{ margin: 0, fontSize: '0.95rem', color: 'rgba(255,255,255,0.72)' }}>
            No habits yet. Create your first habit to start building your streak grid.
          </p>
          <button
            type="button"
            onClick={onAddHabit}
            className="sp-btn-reset sp-pill-btn sp-amber-cta"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Create habit</span>
          </button>
        </div>
      ) : (
        <div className="sp-habits-grid">
          {visible.map((habit) => {
            const cells = padMiniCells(habit.recentCells);
            return (
              <article
                key={habit.id}
                className={`sp-habit-card sp-theme-${habit.theme}`}
              >
                <button
                  type="button"
                  onClick={() => onSelectHabit(habit)}
                  className="sp-btn-reset sp-habit-card-head"
                  aria-label={`Open details for ${habit.name}`}
                >
                  <span style={{ color: 'var(--hc-accent)', display: 'inline-flex', flexShrink: 0 }}>
                    <HabitIcon icon={habit.icon} size={15} />
                  </span>
                  <span className="sp-habit-card-title">{habit.name}</span>
                  {Boolean(habit.currentStreak && habit.currentStreak > 0) && (
                    <span className="cu-habit-streak" aria-label={`${habit.currentStreak} day streak`}>
                      <Flame size={11} aria-hidden="true" />
                      {habit.currentStreak}d
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectHabit(habit)}
                  className="sp-btn-reset sp-mini-heatmap"
                  aria-label={`${habit.name} consistency heatmap`}
                >
                  {cells.map((cell, idx) => (
                    <span
                      key={`${habit.id}-${cell.date}-${idx}`}
                      className="sp-heat-cell"
                      data-level={cell.level}
                      style={{visibility:cell.date?"visible":"hidden"}}
                    />
                  ))}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleCheckIn(habit.id)}
                  aria-pressed={habit.completedToday}
                  disabled={!!busy}
                  aria-label={
                    habit.completedToday
                      ? `Undo check in for ${habit.name}`
                      : `Check in ${habit.name}`
                  }
                  className={`sp-btn-reset sp-checkin-btn ${habit.completedToday ? 'sp-checkin-btn--done' : ''}`}
                >
                  {habit.completedToday ? (
                    <>
                      <span
                        style={{
                          width: 17,
                          height: 17,
                          borderRadius: '9999px',
                          background: '#ffffff',
                          color: '#0e1116',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Check size={12} strokeWidth={3} aria-hidden="true" />
                      </span>
                      <span>Done</span>
                    </>
                  ) : (
                    <span>Check in</span>
                  )}
                </button>
              </article>
            );
          })}
          {habits.length % 2 === 1 && (
            <button type="button" className="sp-btn-reset sp-new-card" onClick={onAddHabit}>
              <Plus size={24} aria-hidden="true" />
              New habit
            </button>
          )}
        </div>
      )}

      {dock}
    </div>
  );
}
