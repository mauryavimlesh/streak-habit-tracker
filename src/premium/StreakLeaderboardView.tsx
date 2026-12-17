import React, { useState } from 'react';
import { ChevronDown, Crown, SlidersHorizontal } from 'lucide-react';
import { PremiumAvatar } from './shared';
import type { LeaderboardEntry, LeaderboardScope, TimeframeOption } from './types';
import './streak-premium.css';

export interface StreakLeaderboardViewProps {
  entries: LeaderboardEntry[];
  scope: LeaderboardScope;
  onScopeChange: (scope: LeaderboardScope) => void;
  regionalLabel?: string;
  timeframes: TimeframeOption[];
  selectedTimeframeId: string;
  onTimeframeChange: (timeframeId: string) => void;
  onFilterClick?: () => void;
  onSelectEntry?: (entry: LeaderboardEntry) => void;
  dock?: React.ReactNode;
}

const PODIUM_BADGE_STYLES: Record<number, { bg: string; ring: string }> = {
  1: { bg: '#f4b942', ring: 'rgba(255, 204, 102, 0.85)' },
  2: { bg: '#d4d4d8', ring: 'rgba(255, 214, 176, 0.72)' },
  3: { bg: '#df8b42', ring: 'rgba(255, 176, 112, 0.72)' },
};

export function StreakLeaderboardView({
  entries,
  scope,
  onScopeChange,
  regionalLabel = 'Regional',
  timeframes,
  selectedTimeframeId,
  onTimeframeChange,
  onFilterClick,
  onSelectEntry,
  dock,
}: StreakLeaderboardViewProps) {
  const [timeframeOpen, setTimeframeOpen] = useState(false);

  const sorted = [...entries].sort((a, b) => a.rank - b.rank);
  const rank1 = sorted.find((e) => e.rank === 1);
  const rank2 = sorted.find((e) => e.rank === 2);
  const rank3 = sorted.find((e) => e.rank === 3);
  const podiumOrder = [rank2, rank1, rank3];
  const restRows = sorted.filter((e) => e.rank >= 4);

  const activeTimeframe =
    timeframes.find((t) => t.id === selectedTimeframeId) || timeframes[0] || { id: 'week', label: 'This week' };

  const scopeTabs: Array<{ id: LeaderboardScope; label: string }> = [
    { id: 'global', label: 'Global' },
    { id: 'friends', label: 'Friends' },
    { id: 'regional', label: regionalLabel },
    { id: 'college', label: 'College' },
  ];

  return (
    <div className="sp-shell sp-shell--amber">
      <header className="sp-header">
        <h1 className="sp-title-xl">Leaderboard</h1>
        <button
          type="button"
          onClick={onFilterClick}
          className="sp-btn-reset sp-icon-circle"
          aria-label="Filter leaderboard"
        >
          <SlidersHorizontal size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      <div className="sp-segmented sp-four" role="tablist" aria-label="Leaderboard scope">
        {scopeTabs.map((tab) => {
          const isActive = scope === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onScopeChange(tab.id)}
              className={`sp-btn-reset sp-segmented-tab ${isActive ? 'sp-segmented-tab--active' : ''}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', position: 'relative' }}>
        <button
          type="button"
          onClick={() => setTimeframeOpen((prev) => !prev)}
          aria-expanded={timeframeOpen}
          aria-haspopup="listbox"
          className="sp-btn-reset sp-pill-btn"
          style={{
            minHeight: 36,
            padding: '0 14px',
            fontSize: '0.84rem',
            background: 'rgba(255, 190, 130, 0.08)',
            borderColor: 'rgba(255, 170, 100, 0.2)',
          }}
        >
          <span>{activeTimeframe.label}</span>
          <ChevronDown size={14} style={{ opacity: 0.72 }} aria-hidden="true" />
        </button>

        {timeframeOpen && timeframes.length > 0 && (
          <div className="sp-menu-popover" role="listbox" aria-label="Select timeframe">
            {timeframes.map((tf) => (
              <button
                key={tf.id}
                type="button"
                role="option"
                aria-selected={tf.id === activeTimeframe.id}
                onClick={() => {
                  onTimeframeChange(tf.id);
                  setTimeframeOpen(false);
                }}
                className="sp-btn-reset sp-menu-item"
              >
                <span>{tf.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {sorted.length === 0 ? (
        <div
          className="sp-amber-card"
          style={{ marginTop: 22, padding: 24, textAlign: 'center', color: 'var(--sp-text-muted)', fontSize: '0.92rem' }}
        >
          No leaderboard entries for this filter yet.
        </div>
      ) : (
        <>
          <section className="sp-podium" aria-label="Top 3 leaders">
            {podiumOrder.map((entry, idx) => {
              const slotRank = idx === 0 ? 2 : idx === 1 ? 1 : 3;
              if (!entry) {
                return <div key={`empty-${slotRank}`} className="sp-podium-col" />;
              }
              const isFirst = slotRank === 1;
              const badge = PODIUM_BADGE_STYLES[slotRank];
              const avatarSize = isFirst ? 66 : 54;
              const stepHeight = isFirst ? 104 : slotRank === 2 ? 84 : 74;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectEntry?.(entry)}
                  className="sp-btn-reset sp-podium-col"
                  aria-label={`Rank ${entry.rank}: ${entry.name}, ${entry.xp.toLocaleString()} XP`}
                >
                  {isFirst && (
                    <Crown
                      size={20}
                      fill="#f5b83d"
                      color="#f5b83d"
                      style={{ marginBottom: 4, filter: 'drop-shadow(0 0 8px rgba(245, 184, 61, 0.65))' }}
                      aria-hidden="true"
                    />
                  )}
                  <div className="sp-podium-avatar-wrap">
                    <div
                      className="sp-podium-avatar"
                      style={{
                        width: avatarSize,
                        height: avatarSize,
                        borderColor: badge.ring,
                      }}
                    >
                      <PremiumAvatar
                        name={entry.name}
                        avatarUrl={entry.avatarUrl}
                        size={avatarSize - 4}
                      />
                    </div>
                    <span
                      className="sp-podium-badge sp-tabular"
                      style={{ background: badge.bg }}
                    >
                      {entry.rank}
                    </span>
                  </div>

                  <div
                    className="sp-podium-step"
                    style={{
                      minHeight: stepHeight,
                      background: isFirst
                        ? 'linear-gradient(180deg, rgba(164, 72, 16, 0.65) 0%, rgba(36, 15, 5, 0.25) 100%)'
                        : undefined,
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.92rem',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {entry.name}
                    </span>
                    <span
                      className="sp-tabular"
                      style={{ fontSize: '0.78rem', color: 'rgba(255, 228, 204, 0.78)' }}
                    >
                      {entry.xp.toLocaleString()} XP
                    </span>
                  </div>
                </button>
              );
            })}
          </section>

          {restRows.length > 0 && (
            <section
              className="sp-amber-card"
              aria-label="Ranked participants"
              style={{ padding: '6px', marginTop: 0, borderRadius: '18px' }}
            >
              {restRows.map((entry, idx) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectEntry?.(entry)}
                  className={`sp-btn-reset sp-rank-row ${entry.isCurrentUser ? 'sp-rank-row--me' : ''}`}
                  style={{
                    borderTop:
                      idx > 0 && !entry.isCurrentUser && !restRows[idx - 1]?.isCurrentUser
                        ? '1px solid rgba(255, 185, 125, 0.1)'
                        : undefined,
                  }}
                >
                  <span
                    className="sp-tabular"
                    style={{ width: 22, fontSize: '0.88rem', color: 'rgba(255,255,255,0.72)' }}
                  >
                    {entry.rank}
                  </span>
                  <PremiumAvatar name={entry.name} avatarUrl={entry.avatarUrl} size={34} />
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: '0.94rem',
                      fontWeight: entry.isCurrentUser ? 600 : 500,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {entry.name}
                    {entry.isCurrentUser && !entry.name.includes('(You)') ? ' (You)' : ''}
                  </span>
                  <span
                    className="sp-tabular"
                    style={{ fontSize: '0.88rem', fontWeight: 500, color: 'rgba(255,255,255,0.88)' }}
                  >
                    {entry.xp.toLocaleString()} XP
                  </span>
                </button>
              ))}
            </section>
          )}
        </>
      )}

      {dock}
    </div>
  );
}
