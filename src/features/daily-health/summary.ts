import {
  getLS, LS_KEYS, type CalorieEntry, type SleepEntry,
  type ExerciseEntry, type HydrationEntry,
} from '@/utils/localStorage';

/** Local calendar dates keep date-only records on their intended day. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function recordDay(value: string): string | null {
  if (typeof value !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : localDay(date);
}

export function shiftDay(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const result = new Date(year, month - 1, date, 12);
  result.setDate(result.getDate() + amount);
  return localDay(result);
}

function entriesForDay<T extends { date: string }>(key: string, day: string): T[] {
  const entries = getLS<T[]>(key, []);
  return Array.isArray(entries) ? entries.filter(entry => entry && recordDay(entry.date) === day) : [];
}

function sum<T>(entries: T[], getValue: (entry: T) => number): number | null {
  const values = entries.map(getValue).filter(value => Number.isFinite(value) && value >= 0);
  return values.length ? Math.round(values.reduce((total, value) => total + value, 0) * 10) / 10 : null;
}

export function dailySummary(day: string) {
  const calories = entriesForDay<CalorieEntry>(LS_KEYS.CALORIE_LOG, day);
  const sleep = entriesForDay<SleepEntry>(LS_KEYS.SLEEP_LOG, day);
  const exercise = entriesForDay<ExerciseEntry>(LS_KEYS.EXERCISE_LOG, day);
  const water = entriesForDay<HydrationEntry>(LS_KEYS.HYDRATION_LOG, day);
  return {
    calories: sum(calories, entry => entry.calories),
    sleep: sum(sleep, entry => entry.hours),
    exercise: sum(exercise, entry => entry.duration),
    water: sum(water, entry => entry.cups),
  };
}
