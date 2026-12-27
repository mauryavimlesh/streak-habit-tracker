import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Check,
  LayoutGrid,
  Plus,
  Search,
  Settings,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { HabitIcon } from './shared';
import type { HabitAccentTheme, HabitIconKey, HeatmapCell } from './types';

export interface HabitKitItem {
  id: string;
  name: string;
  theme: HabitAccentTheme;
  icon: HabitIconKey;
  completedToday: boolean;
  gridCells: HeatmapCell[];
  streak: number;
  category?: string;
}

interface HabitKitViewProps {
  habits: HabitKitItem[];
  globalStreak: number;
  busy: string;
  onAddHabit: () => void;
  onSelectHabit: (habit: HabitKitItem) => void;
  onToggleCheckIn: (habitId: string) => void;
  onNavigate: (path: string) => void;
}

const DOT_PALETTE: Record<HabitAccentTheme, { dim: string; levels: string[]; accent: string; softBg: string }> = {
  emerald: {
    dim: '#1b1d20',
    levels: ['#1b1d20', '#14532d', '#16a34a', '#4ade80'],
    accent: '#4ade80',
    softBg: 'rgba(74, 222, 128, 0.14)',
  },
  cyan: {
    dim: '#1b1d20',
    levels: ['#1b1d20', '#164e63', '#0891b2', '#38bdf8'],
    accent: '#38bdf8',
    softBg: 'rgba(56, 189, 248, 0.14)',
  },
  indigo: {
    dim: '#1b1d20',
    levels: ['#1b1d20', '#312e81', '#6366f1', '#a78bfa'],
    accent: '#a78bfa',
    softBg: 'rgba(167, 139, 250, 0.14)',
  },
  orange: {
    dim: '#1b1d20',
    levels: ['#1b1d20', '#7c2d12', '#ea580c', '#fb923c'],
    accent: '#fb923c',
    softBg: 'rgba(251, 146, 60, 0.14)',
  },
  rose: {
    dim: '#1b1d20',
    levels: ['#1b1d20', '#881337', '#e11d48', '#fb7185'],
    accent: '#fb7185',
    softBg: 'rgba(251, 113, 133, 0.14)',
  },
  amber: {
    dim: '#1b1d20',
    levels: ['#1b1d20', '#713f12', '#d97706', '#facc15'],
    accent: '#facc15',
    softBg: 'rgba(250, 204, 21, 0.14)',
  },
};

function ContributionGrid({ cells, theme }: { cells: HeatmapCell[]; theme: HabitAccentTheme }) {
  const palette = DOT_PALETTE[theme] || DOT_PALETTE.emerald;
  // Dense horizontal contribution grid (fills 100% card width cleanly)
  const cols = Math.max(1, Math.ceil(cells.length / 5));
  return (
    <div
      className="w-full grid grid-rows-5 grid-flow-col gap-[4px]"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      aria-label="Habit contribution grid"
    >
      {cells.map((c, idx) => {
        const lvl = c.date ? Math.min(3, Math.max(0, c.level)) : 0;
        return (
          <span
            key={(c.date || 'blank') + idx}
            title={c.label}
            className="w-full aspect-square rounded-[3px] transition-colors"
            style={{
              backgroundColor: c.date ? palette.levels[lvl] : '#121316',
              boxShadow: lvl === 3 ? `0 0 8px ${palette.accent}55` : 'none',
            }}
          />
        );
      })}
    </div>
  );
}

export function HabitKitView({
  habits,
  globalStreak,
  busy,
  onAddHabit,
  onSelectHabit,
  onToggleCheckIn,
  onNavigate,
}: HabitKitViewProps) {
  const [filter, setFilter] = useState<'all' | 'done' | 'left'>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const doneCount = habits.filter((h) => h.completedToday).length;
  const totalCount = habits.length;

  const visibleHabits = useMemo(() => {
    return habits.filter((h) => {
      if (filter === 'done' && !h.completedToday) return false;
      if (filter === 'left' && h.completedToday) return false;
      if (query.trim() && !h.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
      return true;
    });
  }, [habits, filter, query]);

  const dockItems = [
    { icon: LayoutGrid, label: 'Habits', path: '/', active: true },
    { icon: Timer, label: 'Focus', path: '/focus' },
    { icon: Users, label: 'Connect', path: '/social' },
    { icon: BarChart3, label: 'Stats', path: '/analytics' },
    { icon: CalendarDays, label: 'Plan', path: '/calendar' },
    { icon: Settings, label: 'Settings', path: '/settings' },
  ];

  return (
    <div className="min-h-dvh bg-[#000000] text-[#f5f5f7] pb-28">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 space-y-5">
        {/* Crisp AMOLED Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-[-0.035em] leading-none text-white">
              Habits
            </h1>
            <p className="text-xs font-medium text-white/45 mt-1.5 tabular-nums">
              {doneCount}/{totalCount} today{globalStreak > 0 ? ` · ${globalStreak}d streak` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search habits"
              className="w-9 h-9 rounded-full bg-[#141518] border border-white/[0.09] flex items-center justify-center text-white/75 hover:text-white hover:bg-[#1d1f24] transition cursor-pointer"
            >
              {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onAddHabit}
              aria-label="New habit"
              className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:bg-white/90 active:scale-95 transition cursor-pointer"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </header>

        {/* Optional Search Input */}
        {searchOpen && (
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#111214] border border-white/[0.1]">
            <Search className="w-4 h-4 text-white/40 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter habits..."
              className="flex-1 bg-transparent text-sm text-white placeholder-white/35 outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-xs font-semibold text-white/60 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Minimal Filter Pills */}
        {totalCount > 0 && (
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${totalCount})` },
                { id: 'left', label: `Left (${totalCount - doneCount})` },
                { id: 'done', label: `Done (${doneCount})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  filter === pill.id
                    ? 'bg-white text-black'
                    : 'bg-[#121316] border border-white/[0.08] text-white/55 hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}

        {/* HabitKit Card Grid (1-col phone, 2-col laptop) */}
        {visibleHabits.length === 0 ? (
          <div className="rounded-[22px] bg-[#0f1012] border border-white/[0.08] p-10 text-center space-y-3">
            <p className="text-sm text-white/55">
              {totalCount === 0 ? 'No habits yet. Start your first grid.' : 'No habits match this filter.'}
            </p>
            <button
              type="button"
              onClick={onAddHabit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Habit</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleHabits.map((h) => {
              const palette = DOT_PALETTE[h.theme] || DOT_PALETTE.emerald;
              const isBusy = busy === h.id;
              return (
                <article
                  key={h.id}
                  className="rounded-[22px] bg-[#0f1012] border border-white/[0.08] hover:border-white/[0.15] p-4 space-y-3.5 transition-colors"
                >
                  {/* Top Row: Icon + Name + Streak + Tactile Check Button */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectHabit(h)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                    >
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: palette.softBg, color: palette.accent }}
                      >
                        <HabitIcon icon={h.icon} className="w-[18px] h-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold text-white truncate group-hover:opacity-90">
                          {h.name}
                        </h2>
                        <p className="text-[11px] font-medium text-white/45 tabular-nums">
                          {h.streak > 0 ? `${h.streak} day streak` : h.category || 'Daily'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={h.completedToday}
                      aria-label={h.completedToday ? `Undo ${h.name}` : `Check in ${h.name}`}
                      onClick={() => onToggleCheckIn(h.id)}
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-all active:scale-90 cursor-pointer disabled:opacity-50"
                      style={
                        h.completedToday
                          ? {
                              backgroundColor: palette.accent,
                              borderColor: palette.accent,
                              color: '#050506',
                              boxShadow: `0 0 14px ${palette.accent}55`,
                            }
                          : {
                              backgroundColor: '#191a1e',
                              borderColor: 'rgba(255,255,255,0.12)',
                              color: 'rgba(255,255,255,0.55)',
                            }
                      }
                    >
                      <Check className="w-4 h-4 stroke-[2.8]" />
                    </button>
                  </div>

                  {/* Dense Full-Width Contribution Dot Grid */}
                  <button
                    type="button"
                    onClick={() => onSelectHabit(h)}
                    className="w-full block cursor-pointer"
                    aria-label={`Open full history for ${h.name}`}
                  >
                    <ContributionGrid cells={h.gridCells} theme={h.theme} />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Ultra-Clean Floating AMOLED Pill Dock */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-[max(14px,env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 rounded-full p-1.5 flex items-center gap-1 max-w-[calc(100vw-24px)] overflow-x-auto no-scrollbar border border-white/[0.14]"
        style={{
          background: 'rgba(18, 19, 22, 0.84)',
          backdropFilter: 'blur(28px) saturate(180%)',
          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 16px 40px -10px rgba(0,0,0,0.85)',
        }}
      >
        {dockItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.path)}
              aria-current={item.active ? 'page' : undefined}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all active:scale-95 whitespace-nowrap cursor-pointer shrink-0 ${
                item.active
                  ? 'bg-white text-black'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={item.active ? 2.4 : 1.9} />
              <span className={item.active ? 'inline' : 'hidden sm:inline'}>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
