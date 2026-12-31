import { Capacitor } from '@capacitor/core';
import { Health, type HealthSample, type Workout } from '@capgo/capacitor-health';
import { localDay, shiftDay } from '@/features/daily-health/summary';
import { getLS, setLS } from '@/utils/localStorage';

export const HEALTH_TYPES = ['steps', 'sleep', 'heartRate', 'weight', 'workouts'] as const;
export type ConnectedType = typeof HEALTH_TYPES[number];
const SNAPSHOT_KEY = 'th_health_connect_snapshot_v1';

export interface HealthReading {
  value: number;
  date: string;
  source?: string;
}

export interface HealthSnapshot {
  importedAt: string;
  steps?: Record<string, number>;
  sleep?: HealthReading;
  heartRate?: HealthReading;
  weight?: HealthReading;
  history?: Partial<Record<'sleep' | 'heartRate' | 'weight', HealthReading[]>>;
  workouts?: Workout[];
  refreshed?: Partial<Record<ConnectedType, string>>;
}

export function isAndroidApp() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getHealthSnapshot(): HealthSnapshot | null {
  return getLS<HealthSnapshot | null>(SNAPSHOT_KEY, null);
}

export function clearHealthSnapshot() {
  localStorage.removeItem(SNAPSHOT_KEY);
  window.dispatchEvent(new Event('tastehealth:records-changed'));
}

function reading(sample?: HealthSample): HealthReading | undefined {
  if (!sample || !Number.isFinite(sample.value) || !Number.isFinite(Date.parse(sample.endDate))) return undefined;
  return { value: sample.value, date: sample.endDate, source: sample.sourceName };
}

/** Refresh only the selected, currently authorized records. Imported values remain separate from manual logs. */
export async function importHealthData(types: ConnectedType[]): Promise<HealthSnapshot> {
  if (!isAndroidApp()) throw new Error('Health Connect is available in the Android app.');
  const auth = await Health.checkAuthorization({ read: types });
  const allowed = types.filter(type => auth.readAuthorized.includes(type));
  if (!allowed.length) throw new Error('No selected health permissions have been granted.');

  const now = new Date();
  const startDay = shiftDay(localDay(now), -13);
  const start = new Date(startDay + 'T00:00:00').toISOString();
  const end = now.toISOString();
  const previous = getHealthSnapshot();
  const next: HealthSnapshot = { ...previous, importedAt: end, history: { ...previous?.history }, refreshed: { ...previous?.refreshed } };

  for (const type of allowed) {
    if (type === 'steps') {
      const result = await Health.queryAggregated({
        dataType: 'steps', startDate: start, endDate: end, bucket: 'day', aggregation: 'sum',
      });
      const days: Record<string, number> = {};
      for (const sample of result.samples) {
        const date = new Date(sample.startDate);
        if (Number.isFinite(date.getTime()) && Number.isFinite(sample.value) && sample.value >= 0) {
          days[localDay(date)] = sample.value;
        }
      }
      next.steps = days;
    } else if (type === 'workouts') {
      const workouts: Workout[] = [];
      let anchor: string | undefined;
      const seen = new Set<string>();
      do {
        const page = await Health.queryWorkouts({ startDate: start, endDate: end, limit: 100, anchor });
        workouts.push(...page.workouts.filter(w => Number.isFinite(Date.parse(w.startDate)) && Number.isFinite(w.duration) && w.duration > 0));
        anchor = page.anchor;
        if (anchor && seen.has(anchor)) throw new Error('Repeated workout page.');
        if (anchor) seen.add(anchor);
      } while (anchor && seen.size < 20);
      if (anchor) throw new Error('Too many workouts to import. Please try a smaller data history.');
      next.workouts = workouts;
    } else {
      const result = await Health.readSamples({ dataType: type, startDate: start, endDate: end, limit: 5000 });
      const readings = result.samples.map(reading).filter((r): r is HealthReading => Boolean(r && r.value > 0));
      const byDay = new Map<string, HealthReading>();
      for (const r of readings.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))) {
        const day = localDay(new Date(r.date));
        if (!byDay.has(day)) byDay.set(day, r);
      }
      next.history![type] = [...byDay.values()].reverse();
      next[type] = readings[0];
    }
    next.refreshed![type] = end;
  }
  setLS(SNAPSHOT_KEY, next);
  return next;
}

export async function healthAvailability() {
  if (!isAndroidApp()) return { available: false, reason: 'Android app required' };
  return Health.isAvailable();
}

export async function requestHealthAccess(types: ConnectedType[]) {
  if (!isAndroidApp()) throw new Error('Android app required');
  return Health.requestAuthorization({ read: types });
}

export async function openHealthSettings() {
  if (isAndroidApp()) await Health.openHealthConnectSettings();
}
