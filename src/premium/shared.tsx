import React from 'react';
import {
  Activity,
  Coffee,
  Atom,
  BookOpen,
  Brain,
  Droplets,
  Dumbbell,
  Flame,
  Heart,
  Moon,
  Pencil,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react';
import type { HabitIconKey } from './types';

export function HabitIcon({
  icon,
  size = 16,
  color,
}: {
  icon: HabitIconKey;
  size?: number;
  color?: string;
}) {
  const props = { size, strokeWidth: 2.1, style: color ? { color } : undefined, 'aria-hidden': true as const };
  switch (icon) {
    case 'activity':
      return <Activity {...props} />;
    case 'coffee':
      return <Coffee {...props} />;
    case 'droplet':
      return <Droplets {...props} />;
    case 'pencil':
      return <Pencil {...props} />;
    case 'timer':
      return <Timer {...props} />;
    case 'book':
      return <BookOpen {...props} />;
    case 'atom':
      return <Atom {...props} />;
    case 'dumbbell':
      return <Dumbbell {...props} />;
    case 'flame':
      return <Flame {...props} />;
    case 'heart':
      return <Heart {...props} />;
    case 'moon':
      return <Moon {...props} />;
    case 'sun':
      return <Sun {...props} />;
    case 'brain':
      return <Brain {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

export function PremiumAvatar({
  name,
  avatarUrl,
  size = 38,
}: {
  name: string;
  avatarUrl?: string;
  size?: number;
}) {
  const initials = name.replace(/^@/, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'S';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        style={{
          width: size,
          height: size,
          borderRadius: '9999px',
          objectFit: 'cover',
          display: 'block',
        }}
      />
    );
  }

  return (
    <span
      aria-label={name}
      style={{
        width: size,
        height: size,
        borderRadius: '9999px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, rgba(235, 108, 20, 0.45), rgba(90, 38, 10, 0.85))',
        color: '#fff',
        fontSize: Math.max(11, Math.round(size * 0.36)),
        fontWeight: 700,
      }}
    >
      {initials}
    </span>
  );
}

export function EqualizerBars({
  bars = [7, 13, 9, 15, 8],
  live = false,
}: {
  bars?: number[];
  live?: boolean;
}) {
  return (
    <span className={`sp-eq ${live ? 'sp-eq--live' : ''}`} aria-hidden="true">
      {bars.map((h, idx) => (
        <span
          key={idx}
          className="sp-eq-bar"
          style={{
            height: `${h}px`,
            opacity: live ? 0.95 : 0.45,
          }}
        />
      ))}
    </span>
  );
}
