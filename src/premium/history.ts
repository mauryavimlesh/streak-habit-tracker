import { addDays, parseDateKey } from '../lib/dateUtils';
import { isLogCompleted } from '../lib/habitEngine';
import type { Habit, HabitLog } from '../lib/habitService';

// Week-major order. Monday first, blank future slots, never UTC-shift a date key.
export function historyGrid(today: string, weeks: number, page = 0) {
  const first = addDays(today, -((parseDateKey(today).getDay() + 6) % 7) - 7 * (weeks * (page + 1) - 1));
  return Array.from({length: weeks * 7}, (_, i) => {
    const date = addDays(first,i);
    return date > today ? '' : date;
  });
}
export function dailyEntries(h: Habit, logs: HabitLog[], today: string) {
  const days = new Map<string, HabitLog>();
  for (const log of logs) {
    if (log.habitId !== h.id || !log.date) continue;
    const day = log.date.slice(0,10);
    if (day > today) continue;
    const prev = days.get(day);
    const score = (x: HabitLog) => (x.progressValue ?? (x.status === 'completed' ? x.targetValue || h.targetValue || 1 : 0));
    if (!prev || score(log) >= score(prev)) days.set(day,{...log,date:day});
  }
  return days;
}
export function strength(h: Habit, log?: HabitLog) {
  if (!log) return 0;
  if (isLogCompleted(log,h)) return (log.progressValue ?? Infinity) >= (log.targetValue || h.targetValue || 1) ? 3 : 2;
  return log.progressValue > 0 ? 1 : 0;
}
