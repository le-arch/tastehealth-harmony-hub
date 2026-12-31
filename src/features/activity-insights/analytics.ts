import { localDay, shiftDay, recordDay } from '@/features/daily-health/summary';
import type { HealthSnapshot } from '@/features/health-connect/healthConnect';
import type { ExerciseEntry } from '@/utils/localStorage';

export interface ActivityGoals {
  dailySteps: number | null;
  weeklyMinutes: number | null;
  workoutSource: 'manual' | 'wearable';
}
export const DEFAULT_ACTIVITY_GOALS: ActivityGoals = { dailySteps: null, weeklyMinutes: null, workoutSource: 'manual' };
export const ACTIVITY_GOALS_KEY = 'th_activity_goals_v1';

export function activityDays(today: string, snapshot: HealthSnapshot | null, manual: ExerciseEntry[], source: ActivityGoals['workoutSource']) {
  return Array.from({ length: 14 }, (_, index) => {
    const day = shiftDay(today, index - 13);
    const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
    const steps = snapshot?.steps?.[day];
    let minutes: number | null = null;
    if (source === 'manual') {
      const entries = manual.filter(e => recordDay(e.date) === day && valid(e.duration));
      if (entries.length) minutes = entries.reduce((sum, e) => sum + e.duration, 0);
    } else {
      const workouts = snapshot?.workouts?.filter(w => recordDay(w.startDate) === day) || [];
      if (workouts.length) {
        // Merge overlapping sessions from different sources to avoid counting the same time twice.
        const intervals = workouts.map(w => [Date.parse(w.startDate), Date.parse(w.endDate)])
          .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
          .sort((a, b) => a[0] - b[0]);
        let end = 0, total = 0;
        for (const [start, stop] of intervals) {
          total += Math.max(0, stop - Math.max(start, end));
          end = Math.max(end, stop);
        }
        if (intervals.length) minutes = Math.round(total / 6000) / 10;
      }
    }
    const latest = (type: 'sleep' | 'heartRate' | 'weight') => {
      const readings = snapshot?.history?.[type] || (snapshot?.[type] ? [snapshot[type]!] : []);
      return readings.filter(r => recordDay(r.date) === day && valid(r.value) && r.value > 0)
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0]?.value ?? null;
    };
    return { day, steps: valid(steps) ? steps : null, minutes, sleep: latest('sleep'), heartRate: latest('heartRate'), weight: latest('weight') };
  });
}

export type ActivityDay = ReturnType<typeof activityDays>[number];
export type TrendMetric = 'steps' | 'minutes' | 'sleep' | 'heartRate' | 'weight';

export function periodSummary(days: ActivityDay[], metric: TrendMetric) {
  const values = days.map(day => day[metric]).filter((value): value is number => value !== null);
  const total = values.reduce((sum, value) => sum + value, 0);
  return { days: values.length, total: values.length ? total : null, average: values.length ? total / values.length : null };
}

export function currentWeekStart(today: string) {
  const [y, m, d] = today.split('-').map(Number);
  return shiftDay(today, -((new Date(y, m - 1, d, 12).getDay() + 6) % 7));
}

export function todayKey() { return localDay(new Date()); }
