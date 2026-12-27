/**
 * Ultra-efficient Monthly Habit Log Rollup Primitive (30x fewer Firestore reads).
 *
 * Instead of storing 1 Firestore document per habit check-in (~3,000+ docs/year),
 * pack a user's entire month into ONE document:
 *   collection: `habit_months`
 *   doc id:     `${userId}_${YYYY-MM}`
 *   schema: {
 *     userId: string,
 *     month: '2026-12',
 *     days: {
 *       '2026-12-27': {
 *         [habitId]: { p: number, s: 'c' | 'p' | 's' | 'f' }
 *       }
 *     },
 *     updatedAt: serverTimestamp()
 *   }
 *
 * Reading a full year of heatmaps drops from 365-6,517 reads -> 12 reads!
 * Combined with IndexedDB persistentLocalCache, repeat loads cost 0 reads.
 */
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { isQuotaPaused, tripQuotaBreaker } from './readBudget';
import type { HabitLog } from './habitService';

type CompactStatus = 'c' | 'p' | 's' | 'f';
const STATUS_TO_COMPACT: Record<string, CompactStatus> = {
  completed: 'c',
  partial: 'p',
  in_progress: 'p',
  skipped: 's',
  failed: 'f',
  missed: 'f',
};
const COMPACT_TO_STATUS: Record<CompactStatus, HabitLog['status']> = {
  c: 'completed',
  p: 'partial',
  s: 'skipped',
  f: 'missed',
};

export interface MonthlyRollupDoc {
  userId: string;
  month: string; // YYYY-MM
  days: Record<string, Record<string, { p: number; s: CompactStatus }>>;
}

export function monthKeyFromDate(dateStr: string): string {
  return (dateStr || '').slice(0, 7);
}

export async function writeHabitDayToMonthlyRollup(
  userId: string,
  habitId: string,
  dateStr: string,
  progressValue: number,
  status: HabitLog['status'],
): Promise<void> {
  if (!userId || !habitId || !dateStr || isQuotaPaused()) return;
  const month = monthKeyFromDate(dateStr);
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  const compact = STATUS_TO_COMPACT[status] || 'p';
  const ref = doc(db, 'habit_months', `${userId}_${month}`);
  try {
    await setDoc(
      ref,
      {
        userId,
        month,
        days: {
          [dateStr]: {
            [habitId]: { p: progressValue, s: compact },
          },
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err: any) {
    if (String(err?.code || '').includes('resource-exhausted')) tripQuotaBreaker();
    throw err;
  }
}

export async function readMonthlyRollupAsLogs(userId: string, month: string): Promise<HabitLog[]> {
  if (!userId || !/^\d{4}-\d{2}$/.test(month) || isQuotaPaused()) return [];
  try {
    const snap = await getDoc(doc(db, 'habit_months', `${userId}_${month}`));
    if (!snap.exists()) return [];
    const data = snap.data() as MonthlyRollupDoc;
    const out: HabitLog[] = [];
    for (const [date, habitsMap] of Object.entries(data.days || {})) {
      for (const [habitId, entry] of Object.entries(habitsMap || {})) {
        out.push({
          id: `rollup_${month}_${date}_${habitId}`,
          habitId,
          userId,
          date,
          progressValue: entry.p,
          status: COMPACT_TO_STATUS[entry.s] || 'partial',
        });
      }
    }
    return out;
  } catch (err: any) {
    if (String(err?.code || '').includes('resource-exhausted')) tripQuotaBreaker();
    return [];
  }
}
