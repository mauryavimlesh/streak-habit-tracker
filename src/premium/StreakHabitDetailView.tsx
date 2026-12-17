import React from 'react';
import {
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Pencil,
  Trophy,
} from 'lucide-react';
import { HabitIcon } from './shared';
import type { HeatmapCell, PremiumHabitDetail } from './types';
import './streak-premium.css';

export interface StreakHabitDetailViewProps {
  habit: PremiumHabitDetail;
  controls?:React.ReactNode; info?:string;
  onBack: () => void;
  onEdit: (habitId: string) => void;
  onPrevPeriod?: () => void;
  onNextPeriod?: () => void;
  onSelectCell?: (cell: HeatmapCell) => void;
  dock?: React.ReactNode;
}

const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function pad20Weeks(cells: HeatmapCell[]): HeatmapCell[] {
  const total = 140;
  if (cells.length >= total) return cells.slice(-total);
  const missing = total - cells.length;
  const padding: HeatmapCell[] = Array.from({ length: missing }, (_, i) => ({
    date: `pad-${i}`,
    level: 0,
  }));
  return [...padding, ...cells];
}

export function StreakHabitDetailView({
  habit,
  controls, info,
  onBack,
  onEdit,
  onPrevPeriod,
  onNextPeriod,
  onSelectCell,
  dock,
}: StreakHabitDetailViewProps) {
  const matrixCells = pad20Weeks(habit.weeksCells);
  const goalPct = Math.max(0, Math.min(100, Math.round(habit.weeklyGoalPercent)));

  return (
    <div className={`sp-shell sp-shell--oled sp-theme-${habit.theme}`}>
      <header className="sp-header">
        <button
          type="button"
          onClick={onBack}
          className="sp-btn-reset sp-icon-circle"
          aria-label="Back to habits"
        >
          <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ color: 'var(--hc-accent)', display: 'inline-flex', flexShrink: 0 }}>
            <HabitIcon icon={habit.icon} size={20} />
          </span>
          <h1
            className="sp-title-md"
            style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {habit.name}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onEdit(habit.id)}
          className="sp-btn-reset sp-icon-circle"
          aria-label={`Edit ${habit.name}`}
        >
          <Pencil size={17} strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      <section className="sp-detail-heatmap-card" aria-label="20-week consistency heatmap">
        <div className="sp-detail-matrix-wrap">
          <div className="sp-detail-weekdays" aria-hidden="true">
            {WEEKDAY_LETTERS.map((day, idx) => (
              <span key={idx}>{day}</span>
            ))}
          </div>
          <div className="sp-detail-grid">
            {matrixCells.map((cell, idx) => (
              <button
                key={`${cell.date}-${idx}`}
                type="button"
                className="sp-detail-cell sp-focusable"
                data-level={cell.level}
                disabled={!cell.date}
                aria-label={cell.label || `${cell.date}: level ${cell.level}`}
                onClick={() => onSelectCell?.(cell)}
              />
            ))}
          </div>
        </div>

        <div className="sp-period-nav">
          <button
            type="button"
            onClick={onPrevPeriod}
            disabled={!onPrevPeriod}
            className="sp-btn-reset sp-icon-circle"
            style={{ width: 38, height: 38, minWidth: 38, minHeight: 38 }}
            aria-label="Previous 20 weeks"
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </button>

          <span style={{ fontSize: '0.88rem', fontWeight: 500, color: 'rgba(255,255,255,0.88)' }}>
            {habit.periodLabel}
          </span>

          <button
            type="button"
            onClick={onNextPeriod}
            disabled={!onNextPeriod || habit.canGoNextPeriod === false}
            className="sp-btn-reset sp-icon-circle"
            style={{
              width: 38,
              height: 38,
              minWidth: 38,
              minHeight: 38,
              opacity: habit.canGoNextPeriod === false ? 0.35 : 1,
            }}
            aria-label="Next 20 weeks"
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      </section>

      {info && <p role="status">{info}</p>}
      {controls}
      <section className="sp-stats-grid" aria-label="Habit statistics">
        <div className="sp-stat-card">
          <div className="sp-stat-label">
            <Flame size={14} style={{ color: 'rgba(255,255,255,0.82)' }} aria-hidden="true" />
            <span>Streak</span>
          </div>
          <div className="sp-stat-value sp-tabular">{habit.currentStreak}</div>
          <div className="sp-stat-sub">Best {habit.bestStreak} {habit.bestStreak === 1 ? 'day' : 'days'}</div>
        </div>

        <div className="sp-stat-card">
          <div className="sp-stat-label">
            <CalendarCheck2 size={14} style={{ color: 'rgba(255,255,255,0.82)' }} aria-hidden="true" />
            <span>Check-ins</span>
          </div>
          <div className="sp-stat-value sp-tabular">{habit.totalCheckIns}</div>
          <div className="sp-stat-sub">{habit.sinceLabel}</div>
        </div>

        <div className="sp-stat-card">
          <div className="sp-stat-label">
            <Clock size={14} style={{ color: 'rgba(255,255,255,0.82)' }} aria-hidden="true" />
            <span>{habit.durationUnitLabel?.startsWith("%")?"Consistency":"Avg. per log"}</span>
          </div>
          <div className="sp-stat-value sp-tabular">{habit.avgDuration}</div>
          <div className="sp-stat-sub">{habit.durationUnitLabel || 'Minutes'}</div>
        </div>

        <div className="sp-stat-card">
          <div className="sp-stat-label">
            <Trophy size={14} style={{ color: 'rgba(255,255,255,0.82)' }} aria-hidden="true" />
            <span>Week so far</span>
          </div>
          <div className="sp-stat-value sp-tabular">{goalPct}%</div>
          <div
            className="sp-goal-track"
            role="progressbar"
            aria-valuenow={goalPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="sp-goal-fill" style={{ width: `${goalPct}%` }} />
          </div>
        </div>
      </section>

      <section aria-label="Recent sessions">
        <h2 className="sp-title-md" style={{ marginBottom: 10 }}>
          Recent sessions
        </h2>
        <div className="sp-sessions-card">
          {habit.recentSessions.length === 0 ? (
            <div className="sp-session-row" style={{ color: 'rgba(255,255,255,0.52)' }}>
              <span>No sessions logged yet</span>
            </div>
          ) : (
            habit.recentSessions.map((session) => (
              <div key={session.id} className="sp-session-row">
                <span style={{ color: 'rgba(255,255,255,0.92)' }}>{session.dateLabel}</span>
                <span className="sp-tabular" style={{ color: 'rgba(255,255,255,0.72)' }}>
                  {session.durationLabel}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {dock}
    </div>
  );
}
