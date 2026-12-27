import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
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
  emerald: ['rgba(255,255,255,0.08)', 'rgba(52,211,153,0.32)', 'rgba(52,211,153,0.62)', '#34d399'],
  orange: ['rgba(255,255,255,0.08)', 'rgba(251,146,60,0.32)', 'rgba(251,146,60,0.64)', '#fb923c'],
  rose: ['rgba(255,255,255,0.08)', 'rgba(251,113,133,0.32)', 'rgba(251,113,133,0.64)', '#fb7185'],
  indigo: ['rgba(255,255,255,0.08)', 'rgba(129,140,248,0.34)', 'rgba(129,140,248,0.65)', '#818cf8'],
  cyan: ['rgba(255,255,255,0.08)', 'rgba(34,211,238,0.32)', 'rgba(34,211,238,0.64)', '#22d3ee'],
  amber: ['rgba(255,255,255,0.08)', 'rgba(250,204,21,0.32)', 'rgba(250,204,21,0.64)', '#facc15'],
};

function MiniHeatmapBox({ cells, theme }: { cells: HeatmapCell[]; theme: HabitAccentTheme }) {
  const palette = HEATMAP_PALETTE[theme] || HEATMAP_PALETTE.amber;
  return (
    <div
      className="grid grid-flow-col grid-rows-7 gap-[3px] p-2 rounded-xl bg-black/20 border border-white/[0.06] shrink-0"
      aria-label="10-week habit checkup heatmap"
    >
      {cells.map((c, idx) => (
        <span
          key={(c.date || 'future') + idx}
          title={c.label}
          className="w-[7px] h-[7px] sm:w-[8px] sm:h-[8px] rounded-[2px] transition-colors"
          style={{
            background: c.date ? palette[Math.min(3, Math.max(0, c.level))] : 'rgba(255,255,255,0.03)',
          }}
        />
      ))}
    </div>
  );
}

const THUMB_COLORS: Record<HabitAccentTheme, string> = {
  emerald: 'from-[#233a30] to-[#131d19] text-[#86efac]',
  orange: 'from-[#4b2716] to-[#23140e] text-[#fdba74]',
  rose: 'from-[#462133] to-[#201219] text-[#f9a8d4]',
  indigo: 'from-[#292b4c] to-[#141526] text-[#a5b4fc]',
  cyan: 'from-[#1a3a45] to-[#0f1d23] text-[#67e8f9]',
  amber: 'from-[#463619] to-[#1f190e] text-[#fde047]',
};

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

  // Build real 7-day smooth bezier spline curves
  const chartW = 280;
  const chartH = 98;
  const primaryPts = weekPoints.map((p, i) => ({
    x: weekPoints.length > 1 ? 14 + (i / (weekPoints.length - 1)) * (chartW - 28) : chartW / 2,
    y: chartH - 16 - (Math.max(0, Math.min(100, p.pct)) / 100) * (chartH - 34),
  }));
  const baselinePts = weekPoints.map((p, i) => {
    const smoothVal = Math.min(100, Math.max(8, p.pct * 0.65 + (i % 2 === 0 ? 18 : 6)));
    return {
      x: weekPoints.length > 1 ? 14 + (i / (weekPoints.length - 1)) * (chartW - 28) : chartW / 2,
      y: chartH - 16 - (smoothVal / 100) * (chartH - 34),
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

  const railItems = [
    { icon: LayoutGrid, label: 'Overview', path: '/', active: true },
    { icon: Timer, label: 'Focus', path: '/focus' },
    { icon: BarChart3, label: 'Analytics', path: '/analytics' },
    { icon: CalendarDays, label: 'Planner', path: '/calendar' },
    { icon: Users, label: 'Connect', path: '/social' },
    { icon: Compass, label: 'Goals', path: '/goals' },
  ];

  return (
    <div className="ed-frame w-full p-0 lg:p-4">
      <div className="ed-canvas max-w-[1440px] mx-auto min-h-dvh lg:min-h-[calc(100dvh-2rem)] lg:rounded-[34px] flex overflow-hidden shadow-2xl">
        {/* Desktop Slim Dark Vertical Icon Rail */}
        <aside className="ed-rail hidden lg:flex lg:sticky lg:top-0 lg:h-[calc(100dvh-2rem)] flex-col items-center justify-between w-[72px] shrink-0 py-5">
          <div className="flex flex-col items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              aria-label="STREAKLOOP Home"
              className="w-10 h-10 rounded-2xl overflow-hidden border border-white/15 bg-black hover:scale-105 transition cursor-pointer"
            >
              <img src="/penguin-512.png" alt="STREAKLOOP" className="w-full h-full object-cover" />
            </button>

            <nav className="flex flex-col items-center gap-2.5" aria-label="Primary sidebar">
              {railItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    title={item.label}
                    aria-label={item.label}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      item.active
                        ? 'bg-white/15 border border-white/30 text-white shadow-sm'
                        : 'text-white/45 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/reminders')}
              title="Reminders"
              aria-label="Reminders"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/settings')}
              title="Settings"
              aria-label="Settings"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-28 lg:pb-8 space-y-5">
          {/* Header Bar */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-[22px] sm:text-[28px] font-bold tracking-tight text-white truncate">
                Streak Overview
              </h1>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/social?tab=friends')}
                aria-label="Inbox"
                className="w-9 h-9 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <Mail className="w-[18px] h-[18px]" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search habits"
                className="w-9 h-9 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <Search className="w-[18px] h-[18px]" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/more')}
                aria-label={`${userName} profile`}
                className="w-9 h-9 rounded-full bg-gradient-to-br from-[#ff8c38] to-[#b54710] border border-white/25 text-white font-bold text-xs flex items-center justify-center shadow-md hover:scale-105 transition cursor-pointer"
              >
                {userInitial}
              </button>
            </div>
          </header>

          {/* Optional Slide-Down Search */}
          {searchOpen && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl ed-card-deep">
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
                  className="text-xs text-white/60 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {/* Top Bento Grid: Hero Card (Left) + Dual Stacked Analytics Cards (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Hero Editorial Card */}
            <section className="lg:col-span-7 ed-hero-card rounded-[28px] p-5 sm:p-7 relative overflow-hidden flex flex-col justify-between min-h-[290px] sm:min-h-[340px]">
              {/* Pop-out 3D Penguin Mascot */}
              <img
                src="/hero-penguin.jpg"
                alt="STREAKLOOP Mascot"
                className="ed-penguin-blend pointer-events-none select-none absolute right-[-24px] sm:right-[-6px] bottom-0 h-[86%] sm:h-[104%] w-auto object-cover object-top opacity-95"
              />

              {/* Headline & CTA */}
              <div className="relative z-10 max-w-[62%] sm:max-w-[54%] space-y-3 sm:space-y-4">
                <p className="text-[11px] sm:text-xs font-medium text-white/70 tracking-wide">
                  Daily Ritual · {doneCount} of {totalCount} done
                </p>
                <h2 className="text-[28px] sm:text-[40px] leading-[1.06] font-semibold tracking-tight text-white">
                  Build Your
                  <br />
                  Momentum
                </h2>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('/focus')}
                    className="px-5 py-2.5 rounded-full bg-white text-[#141415] text-xs sm:text-sm font-bold shadow-lg hover:bg-white/90 active:scale-95 transition cursor-pointer"
                  >
                    Start Now
                  </button>
                  <button
                    type="button"
                    onClick={onAddHabit}
                    className="inline-flex items-center gap-1 px-4 py-2.5 rounded-full bg-black/35 border border-white/20 text-white text-xs sm:text-sm font-semibold hover:bg-black/50 active:scale-95 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                </div>
              </div>

              {/* Frosted 4-Metric Bottom Strip */}
              <div className="relative z-10 ed-metric-strip rounded-[22px] px-3.5 sm:px-5 py-3 sm:py-3.5 mt-6 flex items-center justify-between gap-2 sm:gap-4">
                <div className="grid grid-cols-4 gap-2 sm:gap-5 flex-1 min-w-0">
                  {[
                    { val: `${globalStreak}d`, label: 'Streak', dot: 'bg-sky-400', bar: 'bg-sky-400/70' },
                    { val: lifetimeXP.toLocaleString(), label: 'XP', dot: 'bg-pink-400', bar: 'bg-pink-400/70' },
                    { val: `${completionPct}%`, label: 'Today', dot: 'bg-emerald-400', bar: 'bg-emerald-400/70' },
                    { val: `${doneCount}/${totalCount}`, label: 'Done', dot: 'bg-orange-400', bar: 'bg-orange-400/70' },
                  ].map((m) => (
                    <div key={m.label} className="min-w-0">
                      <div className="text-base sm:text-2xl font-bold text-white leading-none tracking-tight tabular-nums truncate">
                        {m.val}
                      </div>
                      <div className="flex items-center gap-1 mt-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.dot}`} />
                        <span className="text-[10px] sm:text-[11px] text-white/75 truncate">{m.label}</span>
                      </div>
                      <div className={`h-[2px] w-full rounded-full mt-1.5 opacity-60 ${m.bar}`} />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/analytics')}
                  aria-label="Open analytics"
                  className="hidden sm:flex w-9 h-9 rounded-full bg-[#111112] text-white items-center justify-center shrink-0 hover:scale-105 transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </section>

            {/* Right Stacked Analytics Cards */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* Card 1: Dual-Wave Habit Activity Spline */}
              <section className="ed-card rounded-[28px] p-5 flex-1 flex flex-col justify-between min-h-[168px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-medium text-white/85 flex items-center gap-1.5">
                    Habit activity right now
                    <Activity className="w-3.5 h-3.5 text-[#f7d154]" />
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/analytics')}
                    className="text-[11px] text-white/55 hover:text-white cursor-pointer"
                  >
                    7 days
                  </button>
                </div>

                <div className="relative mt-2">
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-[104px] overflow-visible">
                    <defs>
                      <linearGradient id="edBeam" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {/* Subtle peak highlight beam */}
                    <rect
                      x={Math.max(0, peakPt.x - 14)}
                      y={peakPt.y}
                      width="28"
                      height={Math.max(0, chartH - 12 - peakPt.y)}
                      rx="8"
                      fill="url(#edBeam)"
                    />
                    {/* Secondary cream curve */}
                    <path
                      d={buildSmoothPath(baselinePts)}
                      fill="none"
                      stroke="rgba(255,244,214,0.65)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    {/* Primary glowing yellow curve */}
                    <path
                      d={buildSmoothPath(primaryPts)}
                      fill="none"
                      stroke="#f7d154"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    {/* Peak node dot */}
                    <circle cx={peakPt.x} cy={peakPt.y} r="4" fill="#f7d154" stroke="#181615" strokeWidth="2" />
                    {/* Black pill tooltip */}
                    <g transform={`translate(${Math.min(chartW - 44, Math.max(4, peakPt.x - 20))}, ${Math.max(0, peakPt.y - 24)})`}>
                      <rect width="40" height="18" rx="9" fill="#0d0d0e" />
                      <text
                        x="20"
                        y="12.5"
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="700"
                      >
                        {peakPct}%
                      </text>
                    </g>
                    {/* X-axis labels */}
                    {weekPoints.map((p, idx) => (
                      <text
                        key={p.label + idx}
                        x={primaryPts[idx].x}
                        y={chartH - 1}
                        textAnchor="middle"
                        fill="rgba(255,255,255,0.5)"
                        fontSize="9.5"
                      >
                        {p.label}
                      </text>
                    ))}
                  </svg>
                </div>
              </section>

              {/* Card 2: Split Reward & 3D Obsidian Flame Trophy */}
              <section className="ed-card rounded-[28px] p-5 grid grid-cols-12 gap-4 items-center min-h-[152px]">
                <div className="col-span-7 flex flex-col justify-between h-full space-y-2">
                  <span className="text-xs sm:text-sm font-medium text-white/80">Latest Progress</span>
                  <div className="flex items-center gap-2">
                    <svg viewBox="0 0 64 20" className="w-14 h-5" aria-hidden="true">
                      <path
                        d="M2 15 Q12 4 22 12 T42 8 T62 11"
                        fill="none"
                        stroke="#e9f5c9"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="text-[11px] font-semibold text-white/80">▲ {completionPct}%</span>
                  </div>
                  <div>
                    <div className="text-3xl sm:text-4xl font-bold tracking-tight text-[#d9f99d] tabular-nums leading-none">
                      {lifetimeXP.toLocaleString()} XP
                    </div>
                    <p className="text-[11px] text-white/55 mt-1.5 flex items-center gap-1.5">
                      <Flame className="w-3 h-3 text-orange-400" />
                      <span>{globalStreak} day streak active</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/analytics')}
                  className="col-span-5 rounded-2xl overflow-hidden bg-[#35302f] border border-white/10 p-2 flex flex-col items-center hover:border-amber-300/40 transition cursor-pointer"
                >
                  <img
                    src="/streak-badge-3d.jpg"
                    alt="Streak Flame Trophy"
                    className="w-full h-24 object-contain rounded-xl"
                  />
                  <span className="text-[10px] font-medium text-white/75 pt-1">Streak Trophy</span>
                </button>
              </section>
            </div>
          </div>

          {/* Bottom Full-Width Table Card: Top Habits */}
          <section className="ed-card rounded-[28px] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-white">
                  Your top habits in this period
                </h2>
              </div>

              <div className="relative inline-flex items-center">
                <select
                  aria-label="Filter habits"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as 'all' | 'done' | 'todo')}
                  style={{ WebkitAppearance: 'none', MozAppearance: 'none', appearance: 'none', backgroundImage: 'none' }}
                  className="appearance-none pl-4 pr-9 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs font-semibold text-white outline-none cursor-pointer hover:bg-white/[0.12] transition"
                >
                  <option value="all" className="bg-[#1b1919] text-white">All Habits ({totalCount})</option>
                  <option value="done" className="bg-[#1b1919] text-white">Completed ({doneCount})</option>
                  <option value="todo" className="bg-[#1b1919] text-white">Remaining ({totalCount - doneCount})</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-white/70 pointer-events-none absolute right-3" />
              </div>
            </div>

            {filteredHabits.length === 0 ? (
              <div className="py-10 text-center space-y-3 rounded-2xl ed-card-deep">
                <p className="text-sm text-white/70">No habits match this filter yet.</p>
                <button
                  type="button"
                  onClick={onAddHabit}
                  className="px-4 py-2 rounded-full bg-white text-[#141415] text-xs font-bold cursor-pointer"
                >
                  + Create Habit
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredHabits.map((h) => {
                  const isBusy = busy === h.id;
                  const recentDone = h.recentCells.slice(-7).filter((c) => c.level >= 2).length;
                  const recentPct = Math.round((recentDone / 7) * 100);
                  return (
                    <div
                      key={h.id}
                      className="ed-row rounded-[22px] p-4 space-y-3.5 flex flex-col justify-between"
                    >
                      {/* Top Row: Thumbnail + Title + More */}
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectHabit(h)}
                          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                        >
                          <div
                            className={`w-10 h-10 rounded-xl bg-gradient-to-br ${THUMB_COLORS[h.theme] || THUMB_COLORS.amber} border border-white/10 flex items-center justify-center shrink-0`}
                          >
                            <HabitIcon icon={h.icon} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{h.name}</p>
                            <p className="text-[11px] text-white/55 truncate mt-0.5 flex items-center gap-1.5">
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#f7d154]" />
                              <span>{h.streak}d streak · {recentPct}% this week</span>
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectHabit(h)}
                          aria-label={`Open details for ${h.name}`}
                          className="p-1.5 rounded-full text-white/45 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>

                      {/* 10x7 Consistency Checkup Heatmap Box */}
                      <button
                        type="button"
                        onClick={() => onSelectHabit(h)}
                        className="w-full flex justify-start overflow-x-auto no-scrollbar cursor-pointer"
                        aria-label={`View full heatmap for ${h.name}`}
                      >
                        <MiniHeatmapBox cells={h.recentCells} theme={h.theme} />
                      </button>

                      {/* Bottom Row: Frequency + Check-in Button */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-white/50 capitalize">
                          {h.category || 'Daily Habit'}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-pressed={h.completedToday}
                          onClick={() => onToggleCheckIn(h.id)}
                          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                            h.completedToday
                              ? 'bg-emerald-400/20 border border-emerald-400/40 text-emerald-300'
                              : 'bg-white text-[#141415] hover:bg-white/90'
                          }`}
                        >
                          {h.completedToday && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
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
    </div>
  );
}
