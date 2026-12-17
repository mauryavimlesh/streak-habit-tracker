import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  MoreHorizontal,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RainAudioEngine } from './rainAudio';
import { EqualizerBars, HabitIcon, PremiumAvatar } from './shared';
import type { FocusSubjectOption } from './types';
import './streak-premium.css';

export interface StreakFocusViewProps {
  subjects: FocusSubjectOption[];
  selectedSubjectId: string;
  onSelectSubject: (subjectId: string) => void;
  totalSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  hasStarted: boolean;
  onAudioError: (error: unknown) => void;
  coStudyFriends?: Array<{ id: string; name: string; avatarUrl?: string }>;
  onTogglePause: () => void;
  onStop: () => void;
  onBack: () => void;
  onOpenOptions?: () => void;
  rainVolume?: number;
  onRainToggle?: (playing: boolean) => void;
  dock?: React.ReactNode;
}

function formatClock(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function StreakFocusView({
  subjects,
  selectedSubjectId,
  onSelectSubject,
  totalSeconds,
  remainingSeconds,
  isRunning,
  hasStarted,
  onAudioError,
  coStudyFriends = [],
  onTogglePause,
  onStop,
  onBack,
  onOpenOptions,
  rainVolume = 0.42,
  onRainToggle,
  dock,
}: StreakFocusViewProps) {
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [isRainPlaying, setIsRainPlaying] = useState(false);
  const rainEngineRef = useRef<RainAudioEngine | null>(null);

  useEffect(() => {
    const engine = new RainAudioEngine();
    rainEngineRef.current = engine;
    return () => {
      engine.dispose();
      rainEngineRef.current = null;
    };
  }, []);

  const handleToggleRain = async () => {
    if (!rainEngineRef.current) return;
    const next = await rainEngineRef.current.toggle(rainVolume);
    setIsRainPlaying(next);
    onRainToggle?.(next);
  };

  const activeSubject =
    subjects.find((s) => s.id === selectedSubjectId) ||
    subjects[0] || { id: 'default', name: 'Focus', icon: 'atom' as const };

  const progress = Math.max(0, Math.min(1, remainingSeconds / Math.max(1, totalSeconds)));
  const totalTicks = 60;
  const activeTicks = Math.round(progress * totalTicks);


  return (
    <div className="sp-shell sp-shell--amber">
      <header className="sp-header">
        <button
          type="button"
          onClick={onBack}
          className="sp-btn-reset sp-icon-circle"
          aria-label="Back"
        >
          <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <h1 className="sp-title-md" style={{ fontSize: '1.22rem', fontWeight: 700 }}>
          Focus
        </h1>

        <button
          type="button"
          onClick={onOpenOptions}
          className="sp-btn-reset sp-icon-circle"
          aria-label="Focus session options"
        >
          <MoreHorizontal size={19} aria-hidden="true" />
        </button>
      </header>

      <div style={{ display: 'flex', justifyContent: 'center', position: 'relative' }}>
        <button
          type="button"
          disabled={hasStarted}
          onClick={() => setSubjectOpen((prev) => !prev)}
          aria-expanded={subjectOpen}
          aria-haspopup="listbox"
          className="sp-btn-reset sp-pill-btn"
          style={{
            background: 'rgba(255, 190, 130, 0.08)',
            borderColor: 'rgba(255, 170, 100, 0.2)',
            padding: '0 16px', maxWidth:'100%',
          }}
        >
          <HabitIcon icon={activeSubject.icon || 'atom'} size={17} color="#f3c69f" />
          <span style={{overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>{activeSubject.name}</span>
          {!hasStarted && <ChevronDown size={15} style={{ opacity: 0.72 }} aria-hidden="true" />}
        </button>

        {subjectOpen && subjects.length > 0 && (
          <div className="sp-menu-popover" role="listbox" aria-label="Select focus subject">
            {subjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                role="option"
                aria-selected={sub.id === activeSubject.id}
                onClick={() => {
                  onSelectSubject(sub.id);
                  setSubjectOpen(false);
                }}
                className="sp-btn-reset sp-menu-item"
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <HabitIcon icon={sub.icon || 'atom'} size={15} color="#ff923c" />
                  <span>{sub.name}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <section className="sp-focus-ring-wrap" aria-label="Focus countdown">
        <svg
          viewBox="0 0 260 260"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          aria-hidden="true"
        >
          <defs>
            <filter id="sp-tick-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {Array.from({ length: totalTicks }, (_, i) => {
            const angle = (i / totalTicks) * 360;
            const lit = i < activeTicks;
            return (
              <line
                key={i}
                x1="130"
                y1="14"
                x2="130"
                y2="28"
                stroke={lit ? '#ff7d1e' : 'rgba(255, 225, 195, 0.14)'}
                strokeWidth={lit ? '3.4' : '2.8'}
                strokeLinecap="round"
                filter={lit ? 'url(#sp-tick-glow)' : undefined}
                transform={`rotate(${angle} 130 130)`}
              />
            );
          })}
        </svg>

        <div className="sp-focus-center">
          <div className="sp-focus-time sp-tabular">{formatClock(remainingSeconds)}</div>
          <div className="sp-tabular" style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.72)' }}>
            {hasStarted && !isRunning ? 'Paused' : totalSeconds / 60 + ' min session'}
          </div>
        </div>
      </section>

      {coStudyFriends.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            marginBottom: 16,
          }}
        >
          <div className="sp-avatar-stack">
            {coStudyFriends.slice(0, 3).map((f) => (
              <span key={f.id} className="sp-avatar-stack-item">
                <PremiumAvatar name={f.name} avatarUrl={f.avatarUrl} size={26} />
              </span>
            ))}
          </div>
          <span style={{ fontSize: '0.86rem', color: 'rgba(255,255,255,0.8)' }}>
            With {coStudyFriends.length} {coStudyFriends.length === 1 ? 'friend' : 'friends'}
          </span>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <button
          type="button"
          onClick={onTogglePause}
          className="sp-btn-reset sp-pill-btn sp-amber-cta"
          style={{ flex: 1, minHeight: 52, fontSize: '1.02rem' }}
        >
          {isRunning ? (
            <>
              <Pause size={18} fill="#fff" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play size={18} fill="#fff" aria-hidden="true" />
              <span>{hasStarted ? 'Resume' : 'Start'}</span>
            </>
          )}
        </button>

        {hasStarted && <button
          type="button"
          onClick={onStop}
          className="sp-btn-reset sp-icon-circle"
          style={{ width: 52, height: 52, minWidth: 52, minHeight: 52 }}
          aria-label="Stop focus session"
        >
          <Square size={17} fill="#fff" aria-hidden="true" />
        </button>}
      </div>

      <button
        type="button"
        onClick={() => handleToggleRain().catch(onAudioError)}
        aria-pressed={isRainPlaying}
        aria-label={isRainPlaying ? 'Pause rain sounds' : 'Play rain sounds'}
        className="sp-btn-reset sp-amber-card"
        style={{
          width: '100%',
          minHeight: 56,
          padding: '12px 16px',
          borderRadius: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.92rem', fontWeight: 500 }}>
          {isRainPlaying ? (
            <Volume2 size={18} style={{ color: '#ff8a24' }} aria-hidden="true" />
          ) : (
            <VolumeX size={18} style={{ color: 'rgba(255,255,255,0.62)' }} aria-hidden="true" />
          )}
          <span>Rain sounds</span>
        </span>

        <EqualizerBars
          bars={[6, 11, 8, 15, 11, 17, 13, 19, 12, 16, 9, 13, 7]}
          live={isRainPlaying}
        />
      </button>

      {dock}
    </div>
  );
}
