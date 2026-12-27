import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  LayoutGrid,
  Mail,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Timer,
  Users,
} from 'lucide-react';
import { HabitIcon } from './shared';
import type { HabitAccentTheme, HabitIconKey, HeatmapCell } from './types';
import './editorial-dashboard.css';

export interface EditorialHabitRow {
  id: string;
  name: string;
  theme: HabitAccentTheme;
  icon: HabitIconKey;
  completedToday: boolean;
  recentCells: HeatmapCell[];
  streak: number;
  category?: string;
}

export interface WeekPoint {
  label: string;
  count: number;
  pct: number;
}

interface EditorialDashboardProps {
  habits: EditorialHabitRow[];
  globalStreak: number;
  lifetimeXP: number;
  weekPoints: WeekPoint[];
  busy: string;
  userName: string;
  userInitial: string;
  onAddHabit: () => void;
  onSelectHabit: (habit: EditorialHabitRow) => void;
  onToggleCheckIn: (habitId: string) => void;
  onNavigate: (path: string) => void;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

const HEATMAP_PALETTE: Record<HabitAccentTheme, string[]> = {
  emerald: ['rgba(255,255,255,0.09)', 'rgba(52,211,153,0.34)', 'rgba(52,211,153,0.68)', '#4ade80'],
  orange: ['rgba(255,255,255,0.09)', 'rgba(251,146,60,0.34)', 'rgba(251,146,60,0.68)', '#fb923c'],
  rose: ['rgba(255,255,255,0.09)', 'rgba(251,113,133,0.34)', 'rgba(251,113,133,0.68)', '#fb7185'],
  indigo: ['rgba(255,255,255,0.09)', 'rgba(129,140,248,0.36)', 'rgba(129,140,248,0.70)', '#a5b4fc'],
  cyan: ['rgba(255,255,255,0.09)', 'rgba(34,211,238,0.34)', 'rgba(34,211,238,0.68)', '#22d3ee'],
  amber: ['rgba(255,255,255,0.09)', 'rgba(250,204,21,0.34)', 'rgba(250,204,21,0.68)', '#fde047'],
};

const THUMB_COLORS: Record<HabitAccentTheme, string> = {
  emerald: 'from-[#234334] to-[#111e18] text-[#86efac]',
  orange: 'from-[#562b17] to-[#23130d] text-[#fdba74]',
  rose: 'from-[#502138] to-[#201119] text-[#f9a8d4]',
  indigo: 'from-[#2d2f5a] to-[#141528] text-[#c4b5fd]',
  cyan: 'from-[#174150] to-[#0d1f26] text-[#67e8f9]',
  amber: 'from-[#4f3b18] to-[#1f180c] text-[#fde047]',
};

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function WeekCheckupStrip({
  cells,
  theme,
  completedToday,
}: {
  cells: HeatmapCell[];
  theme: HabitAccentTheme;
  completedToday: boolean;
}) {
  const palette = HEATMAP_PALETTE[theme] || HEATMAP_PALETTE.amber;
  const last7 = cells.slice(-7);
  return (
    <div
      className="w-full grid grid-cols-7 gap-1.5 pt-1"
      aria-label="7-day habit checkup strip"
    >
      {last7.map((c, idx) => {
        const isToday = idx === last7.length - 1;
        const done = c.level >= 2 || (isToday && completedToday);
        const partial = !done && c.level === 1;
        return (
          <div key={(c.date || 'day') + idx} title={c.label} className="flex flex-col items-center gap-1.5">
            <span className={`text-[10px] font-semibold ${isToday ? 'text-white' : 'text-white/45'}`}>
              {DAY_LETTERS[idx]}
            </span>
            <div
              className={`w-full h-9 rounded-xl flex items-center justify-center transition-all border ${
                done
                  ? 'border-white/25'
                  : isToday
                    ? 'border-white/30 bg-white/[0.1]'
                    : 'border-white/[0.08] bg-white/[0.04]'
              }`}
              style={
                done
                  ? {
                      background: `linear-gradient(155deg, ${palette[3]}, ${palette[2]})`,
                      boxShadow: `0 6px 14px -4px ${palette[3]}88`,
                    }
                  : partial
                    ? { background: palette[1] }
                    : undefined
              }
            >
              {done ? (
                <Check className="w-3.5 h-3.5 text-[#0e0f12] stroke-[3]" />
              ) : isToday ? (
                <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function EditorialDashboard({
  habits,
  globalStreak,
  lifetimeXP,
  weekPoints,
  busy,
  userName,
  userInitial,
  onAddHabit,
  onSelectHabit,
  onToggleCheckIn,
  onNavigate,
}: EditorialDashboardProps) {
  const [filter, setFilter] = useState<'all' | 'done' | 'todo'>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const doneCount = habits.filter((h) => h.completedToday).length;
  const totalCount = habits.length;
  const completionPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const filteredHabits = useMemo(() => {
    return habits.filter((h) => {
      if (filter === 'done' && !h.completedToday) return false;
      if (filter === 'todo' && h.completedToday) return false;
      if (query.trim() && !h.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
      return true;
    });
  }, [habits, filter, query]);

  const chartW = 280;
  const chartH = 102;
  const primaryPts = weekPoints.map((p, i) => ({
    x: weekPoints.length > 1 ? 14 + (i / (weekPoints.length - 1)) * (chartW - 28) : chartW / 2,
    y: chartH - 18 - (Math.max(0, Math.min(100, p.pct)) / 100) * (chartH - 38),
  }));
  const baselinePts = weekPoints.map((p, i) => {
    const smoothVal = Math.min(100, Math.max(10, p.pct * 0.65 + (i % 2 === 0 ? 20 : 8)));
    return {
      x: weekPoints.length > 1 ? 14 + (i / (weekPoints.length - 1)) * (chartW - 28) : chartW / 2,
      y: chartH - 18 - (smoothVal / 100) * (chartH - 38),
    };
  });

  const peakIdx = useMemo(() => {
    let best = Math.max(0, weekPoints.length - 1);
    let maxVal = -1;
    weekPoints.forEach((p, idx) => {
      if (p.pct >= maxVal) {
        maxVal = p.pct;
        best = idx;
      }
    });
    return best;
  }, [weekPoints]);

  const peakPt = primaryPts[peakIdx] || { x: chartW - 20, y: chartH / 2 };
  const peakPct = weekPoints[peakIdx]?.pct ?? completionPct;

  const dockItems = [
    { icon: LayoutGrid, label: 'Home', path: '/', active: true },
    { icon: Timer, label: 'Focus', path: '/focus' },
    { icon: Users, label: 'Connect', path: '/social' },
    { icon: BarChart3, label: 'Stats', path: '/analytics' },
    { icon: CalendarDays, label: 'Plan', path: '/calendar' },
    { icon: Settings, label: 'Settings', path: '/settings' },
  ];

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="ed-frame w-full p-0 sm:p-4 lg:p-6">
      <div className="ed-canvas max-w-[1320px] mx-auto min-h-dvh sm:min-h-0 sm:rounded-[38px] overflow-hidden">
        {/* Main Content Canvas — Full Width, No Left Sidebar */}
        <div className="relative z-10 px-4 sm:px-7 lg:px-10 pt-5 sm:pt-7 pb-32 space-y-5 sm:space-y-6">
          {/* Premium iOS Header Bar */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                aria-label="STREAKLOOP Home"
                className="w-10 h-10 rounded-[14px] overflow-hidden border border-white/25 bg-black shadow-lg shrink-0 hover:scale-105 transition cursor-pointer"
              >
                <img src="/penguin-512.png" alt="STREAKLOOP" className="w-full h-full object-cover" />
              </button>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55 truncate">
                  {todayLabel}
                </p>
                <h1 className="ed-display text-[22px] sm:text-[30px] font-extrabold text-white leading-tight truncate">
                  Streak Overview
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/social?tab=friends')}
                aria-label="Inbox"
                className="w-9 h-9 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-md flex items-center justify-center text-white/80 hover:text-white hover:bg-white/[0.15] transition cursor-pointer"
              >
                <Mail className="w-4 h-4" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/reminders')}
                aria-label="Reminders"
                className="w-9 h-9 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-md flex items-center justify-center text-white/80 hover:text-white hover:bg-white/[0.15] transition cursor-pointer"
              >
                <Bell className="w-4 h-4" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search habits"
                className="w-9 h-9 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-md flex items-center justify-center text-white/80 hover:text-white hover:bg-white/[0.15] transition cursor-pointer"
              >
                <Search className="w-4 h-4" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/more')}
                aria-label={`${userName} profile`}
                className="w-9 h-9 rounded-full bg-gradient-to-br from-[#ffae70] to-[#c95918] border border-white/35 text-[#1f0f05] font-black text-xs flex items-center justify-center shadow-lg hover:scale-105 transition cursor-pointer"
              >
                {userInitial}
              </button>
            </div>
          </header>

          {/* Optional Slide-Down Search */}
          {searchOpen && (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl ed-card-deep backdrop-blur-xl">
              <Search className="w-4 h-4 text-white/50 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search your habits..."
                className="flex-1 bg-transparent text-sm text-white placeholder-white/40 outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {/* Top Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Hero Feature Card */}
            <section className="lg:col-span-7 ed-hero-card rounded-[32px] p-5 sm:p-7 relative overflow-hidden flex flex-col justify-between min-h-[300px] sm:min-h-[360px]">
              {/* Pop-out 3D Penguin Mascot */}
              <img
                src="/hero-penguin.jpg"
                alt="STREAKLOOP Mascot"
                className="ed-penguin-blend pointer-events-none select-none absolute right-[-28px] sm:right-[-4px] bottom-0 h-[84%] sm:h-[103%] w-auto object-cover object-top"
              />

              {/* Headline & CTAs */}
              <div className="relative z-10 max-w-[65%] sm:max-w-[54%] space-y-3.5 sm:space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/30 border border-white/15 backdrop-blur-md text-[11px] font-semibold text-white/85">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Daily Ritual · {doneCount} of {totalCount}</span>
                </div>
                <h2 className="ed-display text-[32px] sm:text-[48px] leading-[0.98] font-extrabold text-white drop-shadow-sm">
                  Build Your
                  <br />
                  Momentum
                </h2>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('/focus')}
                    className="ed-pill-white px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold active:scale-95 transition cursor-pointer"
                  >
                    Start Now
                  </button>
                  <button
                    type="button"
                    onClick={onAddHabit}
                    className="inline-flex items-center gap-1 px-4 py-2.5 rounded-full bg-black/35 border border-white/25 backdrop-blur-md text-white text-xs sm:text-sm font-semibold hover:bg-black/50 active:scale-95 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                    <span>New Habit</span>
                  </button>
                </div>
              </div>

              {/* Liquid Glass 4-Metric Strip */}
              <div className="relative z-10 ed-metric-strip rounded-[24px] px-4 sm:px-5 py-3.5 mt-7 flex items-center justify-between gap-2 sm:gap-5">
                <div className="grid grid-cols-4 gap-2 sm:gap-6 flex-1 min-w-0">
                  {[
                    { val: `${globalStreak}d`, label: 'Streak', dot: 'bg-sky-400', bar: 'bg-sky-400' },
                    { val: lifetimeXP.toLocaleString(), label: 'XP', dot: 'bg-pink-400', bar: 'bg-pink-400' },
                    { val: `${completionPct}%`, label: 'Today', dot: 'bg-emerald-400', bar: 'bg-emerald-400' },
                    { val: `${doneCount}/${totalCount}`, label: 'Done', dot: 'bg-orange-400', bar: 'bg-orange-400' },
                  ].map((m) => (
                    <div key={m.label} className="min-w-0">
                      <div className="ed-display text-lg sm:text-[28px] font-extrabold text-white leading-none tabular-nums truncate">
                        {m.val}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.dot}`} />
                        <span className="text-[10px] sm:text-[11px] font-medium text-white/80 truncate">
                          {m.label}
                        </span>
                      </div>
                      <div className={`h-[2px] w-full rounded-full mt-1.5 opacity-65 ${m.bar}`} />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/analytics')}
                  aria-label="Open analytics"
                  className="hidden sm:flex w-10 h-10 rounded-full bg-[#101012] border border-white/15 text-white items-center justify-center shrink-0 hover:scale-105 transition shadow-lg cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </section>

            {/* Right Stacked Analytics Pair */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* Dual-Wave Habit Activity Curve */}
              <section className="ed-card rounded-[32px] p-5 sm:p-6 flex-1 flex flex-col justify-between min-h-[175px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-white/90 flex items-center gap-1.5">
                    Habit activity right now
                    <Activity className="w-3.5 h-3.5 text-[#f7d154]" />
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/analytics')}
                    className="px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/10 text-[10px] font-semibold text-white/75 hover:text-white cursor-pointer"
                  >
                    7 days
                  </button>
                </div>

                <div className="relative mt-2">
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-[108px] overflow-visible">
                    <defs>
                      <linearGradient id="edBeam" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fde047" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <line x1="12" y1={chartH - 18} x2={chartW - 12} y2={chartH - 18} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 4" />
                    <line x1="12" y1={(chartH - 18) / 2} x2={chartW - 12} y2={(chartH - 18) / 2} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
                    <rect
                      x={Math.max(0, peakPt.x - 14)}
                      y={peakPt.y}
                      width="28"
                      height={Math.max(0, chartH - 18 - peakPt.y)}
                      rx="8"
                      fill="url(#edBeam)"
                    />
                    <path
                      d={buildSmoothPath(baselinePts)}
                      fill="none"
                      stroke="rgba(255,244,214,0.58)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <path
                      d={buildSmoothPath(primaryPts)}
                      fill="none"
                      stroke="#f7d154"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx={peakPt.x} cy={peakPt.y} r="4.5" fill="#f7d154" stroke="#181615" strokeWidth="2" />
                    <g transform={`translate(${Math.min(chartW - 44, Math.max(4, peakPt.x - 20))}, ${Math.max(0, peakPt.y - 24)})`}>
                      <rect width="40" height="19" rx="9.5" fill="#0d0d0e" stroke="rgba(255,255,255,0.18)" />
                      <text x="20" y="13" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="700">
                        {peakPct}%
                      </text>
                    </g>
                    {weekPoints.map((p, idx) => (
                      <text
                        key={p.label + idx}
                        x={primaryPts[idx].x}
                        y={chartH - 2}
                        textAnchor="middle"
                        fill="rgba(255,255,255,0.55)"
                        fontSize="9.5"
                        fontWeight="500"
                      >
                        {p.label}
                      </text>
                    ))}
                  </svg>
                </div>
              </section>

              {/* Split Reward & 3D Obsidian Flame Trophy */}
              <section className="ed-card rounded-[32px] p-5 sm:p-6 grid grid-cols-12 gap-4 items-center min-h-[158px]">
                <div className="col-span-7 flex flex-col justify-between h-full space-y-2.5">
                  <span className="text-xs sm:text-sm font-semibold text-white/85">Latest Progress</span>
                  <div className="flex items-center gap-2">
                    <svg viewBox="0 0 64 20" className="w-14 h-5" aria-hidden="true">
                      <path
                        d="M2 15 Q12 4 22 12 T42 8 T62 11"
                        fill="none"
                        stroke="#d9f99d"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="px-2 py-0.5 rounded-full bg-lime-300/15 border border-lime-300/25 text-[10px] font-bold text-[#d9f99d]">
                      ▲ {completionPct}%
                    </span>
                  </div>
                  <div>
                    <div className="ed-display text-3xl sm:text-[42px] font-extrabold text-[#d9f99d] tabular-nums leading-none">
                      {lifetimeXP.toLocaleString()} XP
                    </div>
                    <p className="text-[11px] text-white/60 mt-1.5 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-orange-400" />
                      <span>{globalStreak} day streak active</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/analytics')}
                  className="col-span-5 relative rounded-[22px] overflow-hidden border border-white/15 h-[132px] sm:h-[138px] hover:border-amber-300/45 transition shadow-inner cursor-pointer group"
                >
                  <img
                    src="/streak-badge-3d.jpg"
                    alt="Streak Flame Trophy"
                    className="absolute inset-0 w-full h-full object-cover object-center scale-105 group-hover:scale-110 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-2 text-center">
                    <span className="text-[10px] font-semibold tracking-wide text-white/95">
                      Streak Trophy
                    </span>
                  </div>
                </button>
              </section>
            </div>
          </div>

          {/* Bottom Bento Grid: 10x7 Checkup Heatmap Cards */}
          <section className="ed-card rounded-[32px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="ed-display text-lg sm:text-[22px] font-bold text-white">
                  Your Habits &amp; Checkup Heatmaps
                </h2>
                <p className="text-[11px] text-white/55 mt-0.5">
                  Tap any box to inspect 20-week history or hit Check in
                </p>
              </div>

              <div className="relative inline-flex items-center">
                <select
                  aria-label="Filter habits"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as 'all' | 'done' | 'todo')}
                  style={{ WebkitAppearance: 'none', MozAppearance: 'none', appearance: 'none', backgroundImage: 'none' }}
                  className="pl-4 pr-9 py-2 rounded-full bg-white/[0.1] border border-white/20 backdrop-blur-md text-xs font-semibold text-white outline-none cursor-pointer hover:bg-white/[0.16] transition"
                >
                  <option value="all" className="bg-[#1b1919] text-white">All Habits ({totalCount})</option>
                  <option value="done" className="bg-[#1b1919] text-white">Completed ({doneCount})</option>
                  <option value="todo" className="bg-[#1b1919] text-white">Remaining ({totalCount - doneCount})</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-white/75 pointer-events-none absolute right-3" />
              </div>
            </div>

            {filteredHabits.length === 0 ? (
              <div className="py-10 text-center space-y-3 rounded-2xl ed-card-deep">
                <p className="text-sm text-white/70">No habits match this filter yet.</p>
                <button
                  type="button"
                  onClick={onAddHabit}
                  className="ed-pill-white px-5 py-2 rounded-full text-xs font-bold cursor-pointer"
                >
                  + Create Habit
                </button>
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  filteredHabits.length === 1
                    ? 'grid-cols-1'
                    : filteredHabits.length === 2 || filteredHabits.length === 4
                      ? 'grid-cols-1 md:grid-cols-2'
                      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {filteredHabits.map((h) => {
                  const isBusy = busy === h.id;
                  const recentDone = h.recentCells.slice(-7).filter((c) => c.level >= 2).length;
                  const recentPct = Math.round((recentDone / 7) * 100);
                  return (
                    <div
                      key={h.id}
                      className="ed-row rounded-[26px] p-4 space-y-3.5 flex flex-col justify-between"
                    >
                      {/* Top Header */}
                      <div className="flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectHabit(h)}
                          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                        >
                          <div
                            className={`w-11 h-11 rounded-[14px] bg-gradient-to-br ${THUMB_COLORS[h.theme] || THUMB_COLORS.amber} border border-white/15 flex items-center justify-center shadow-md shrink-0`}
                          >
                            <HabitIcon icon={h.icon} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{h.name}</p>
                            <p className="text-[11px] text-white/55 truncate mt-0.5 flex items-center gap-1.5">
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#f7d154]" />
                              <span>{h.streak}d streak · {recentPct}% wk</span>
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectHabit(h)}
                          aria-label={`Open details for ${h.name}`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Sleek 7-Day iOS Checkup Pill Strip */}
                      <button
                        type="button"
                        onClick={() => onSelectHabit(h)}
                        className="w-full block cursor-pointer"
                        aria-label={`View full 20-week heatmap for ${h.name}`}
                      >
                        <WeekCheckupStrip
                          cells={h.recentCells}
                          theme={h.theme}
                          completedToday={h.completedToday}
                        />
                      </button>

                      {/* Bottom Action Bar */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] font-medium text-white/50 capitalize">
                          {h.category || 'Daily Habit'}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-pressed={h.completedToday}
                          onClick={() => onToggleCheckIn(h.id)}
                          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
                            h.completedToday
                              ? 'bg-emerald-400/20 border border-emerald-400/45 text-emerald-300'
                              : 'ed-pill-white hover:brightness-95'
                          }`}
                        >
                          {h.completedToday && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                          <span>{h.completedToday ? 'Done' : 'Check in'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Centered iPhone Liquid Glass Bottom Floating Dock (Phone + Laptop!) */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-[max(16px,env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 ed-glass-dock rounded-full p-1.5 flex items-center gap-1 max-w-[calc(100vw-24px)] overflow-x-auto no-scrollbar"
      >
        {dockItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.path)}
              aria-current={item.active ? 'page' : undefined}
              className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap cursor-pointer shrink-0 ${
                item.active
                  ? 'ed-dock-pill-active'
                  : 'text-white/70 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={item.active ? 2.3 : 1.9} />
              <span className={item.active ? 'inline' : 'hidden sm:inline'}>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
