import React from 'react';
import { Check, Flame, Plus } from 'lucide-react';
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

  return (
    <div className="sp-shell sp-shell--oled">
      <header className="sp-header">
        <div
          className="sp-pill-btn sp-tabular"
          aria-label={`Current global streak: ${globalStreak} ${globalStreak === 1 ? "day" : "days"}`}
          style={{ cursor: 'default', minHeight: 38, padding: '0 12px' }}
        >
          <Flame size={16} style={{ color: '#ff7b1c', fill: '#ff7b1c' }} aria-hidden="true" />
          <span>{globalStreak}</span>
        </div>

        <h1 className="sp-title-md" style={{ fontSize: '1.22rem', fontWeight: 700 }}>
          {title}
        </h1>

        <button
          type="button"
          onClick={onAddHabit}
          className="sp-btn-reset sp-pill-btn"
          aria-label="Add new habit"
        >
          <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
          <span>Add</span>
        </button>
      </header>

      <section aria-label="Today progress">
        <div className="sp-habits-progress-row">
          <span style={{ fontSize: '0.96rem', fontWeight: 600 }}>Today</span>
          <span className="sp-tabular" style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.72)' }}>
            {completedCount} of {totalCount} done
          </span>
        </div>
        <div className="sp-habits-segments" role="progressbar" aria-valuenow={completedCount} aria-valuemin={0} aria-valuemax={Math.max(1, totalCount)}>
          {totalCount === 0 ? (
            <div className="sp-habits-segment" />
          ) : (
            habits.map((h, i) => (
              <div
                key={h.id}
                className={`sp-habits-segment ${i < completedCount ? 'sp-habits-segment--done' : ''}`}
              />
            ))
          )}
        </div>
      </section>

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
          {habits.map((habit) => {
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
