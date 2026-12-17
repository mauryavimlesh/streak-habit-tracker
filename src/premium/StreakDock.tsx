import React from 'react';
import { LayoutGrid, Timer, Users, Trophy } from 'lucide-react';
import type { PremiumTab } from './types';
import './streak-premium.css';

export interface StreakDockProps {
  activeTab: PremiumTab;
  onSelectTab: (tab: PremiumTab) => void;
  className?: string;
}

const DOCK_ITEMS: Array<{
  id: PremiumTab;
  label: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { id: 'habits', label: 'Habits', Icon: LayoutGrid },
  { id: 'focus', label: 'Focus', Icon: Timer },
  { id: 'social', label: 'Social', Icon: Users },
  { id: 'leaderboard', label: 'Leaderboard', Icon: Trophy },
];

export function StreakDock({ activeTab, onSelectTab, className }: StreakDockProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className={`sp-dock-outer ${className ?? ''}`.trim()}
    >
      {DOCK_ITEMS.map(({ id, label, Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelectTab(id)}
            className={`sp-btn-reset sp-dock-btn ${isActive ? 'sp-dock-btn--active' : ''}`}
          >
            <Icon size={21} strokeWidth={2} />
          </button>
        );
      })}
    </nav>
  );
}
