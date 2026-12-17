import { points } from './core';

type Score = {
  id: string;
  handle?: string;
  india?: boolean;
  group?: string;
  xp?: number;
  total?: number;
};

export function rankScores(rows: Score[], uid: string, friends: string[], blocked: string[],
                           scope: string, period: string, now: number) {
  const group = rows.find(r => r.id === uid)?.group;
  const circle = new Set([uid, ...friends]);
  const hidden = new Set(blocked);
  return rows
    .filter(r => !hidden.has(r.id) && typeof r.handle === 'string' && (
      scope === 'Global' ||
      (scope === 'Friends' && circle.has(r.id)) ||
      (scope === 'India' && r.india === true) ||
      (scope === 'College' && group && r.group === group)
    ))
    .map(r => ({ id: r.id, handle: r.handle!, value: points(r, period, now) || 0 }))
    .sort((a, b) => b.value - a.value || a.handle.localeCompare(b.handle));
}
