export const BACKUP_FORMAT = 'tastehealth-records';
export const MAX_BACKUP_BYTES = 15 * 1024 * 1024;
export type BackupGroup = 'logs' | 'meals' | 'goals' | 'profile' | 'wearables';
export const GROUP_LABELS: Record<BackupGroup, string> = {
  logs: 'Health logs', meals: 'Meals, recipes and journal', goals: 'Goals and preferences',
  profile: 'Profile and nutrition preferences', wearables: 'Imported wearable data',
};
export const DEFAULT_GROUPS: BackupGroup[] = ['logs', 'meals', 'goals'];

const arrays: Record<string, BackupGroup> = {
  th_calorie_log: 'logs', th_sleep_log: 'logs', th_exercise_log: 'logs', th_hydration_log: 'logs',
  th_bmi_log: 'logs', th_mood_log: 'logs', th_heart_rate_log: 'logs', th_blood_pressure_log: 'logs',
  th_body_temp_log: 'logs', th_motion_sessions: 'logs', th_meal_plans: 'meals',
  th_custom_meal_database: 'meals', th_custom_recipes: 'meals', th_journal_entries: 'meals',
  th_saved_goals: 'goals',
};
const singles: Record<string, BackupGroup> = {
  th_nutrition_goal: 'goals', th_nutrition_prefs: 'profile', th_activity_goals_v1: 'goals',
  th_profile: 'profile', th_health_connect_snapshot_v1: 'wearables',
};
function own(map: object, key: string) { return Object.prototype.hasOwnProperty.call(map, key); }
export function groupForKey(key: string): BackupGroup | undefined {
  if (/^th_daily_meals_\d{4}-\d{2}-\d{2}$/.test(key)) return 'meals';
  if (own(arrays, key)) return arrays[key];
  if (own(singles, key)) return singles[key];
}
export function isArrayKey(key: string) { return own(arrays, key) || /^th_daily_meals_\d{4}-\d{2}-\d{2}$/.test(key); }
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function validValue(key: string, value: unknown) {
  return isArrayKey(key)
    ? Array.isArray(value) && value.every(item => object(item) && typeof item.id === 'string' && item.id.length > 0)
    : object(value);
}
export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  createdAt: string;
  records: Record<string, unknown>;
}
export interface RecordStore {
  length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export function createBackup(store: RecordStore, groups: BackupGroup[], now = new Date()): Backup {
  const records: Record<string, unknown> = {};
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    const group = key && groupForKey(key);
    if (!key || !group || !groups.includes(group)) continue;
    const raw = store.getItem(key);
    if (raw === null) continue;
    const value: unknown = JSON.parse(raw);
    if (!validValue(key, value)) throw new Error('A local record could not be included: ' + key);
    records[key] = value;
  }
  return { format: BACKUP_FORMAT, version: 1, createdAt: now.toISOString(), records };
}
export function parseBackup(json: string): Backup {
  const value: unknown = JSON.parse(json);
  if (!object(value) || value.format !== BACKUP_FORMAT || value.version !== 1 ||
    typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) || !object(value.records)) {
    throw new Error('This is not a supported TasteHealth backup.');
  }
  for (const [key, item] of Object.entries(value.records)) {
    if (!groupForKey(key) || !validValue(key, item)) throw new Error('The backup contains an unsupported record.');
  }
  return value as unknown as Backup;
}
export interface MergePreview {
  additions: number; conflicts: number; unchanged: number; settings: number;
  changes: Record<string, string>;
}
/** Existing records win when IDs match. Singleton replacement is an explicit choice. */
export function previewMerge(store: RecordStore, backup: Backup, replaceSettings: boolean): MergePreview {
  const result: MergePreview = { additions: 0, conflicts: 0, unchanged: 0, settings: 0, changes: {} };
  for (const [key, incoming] of Object.entries(backup.records)) {
    const raw = store.getItem(key);
    if (!isArrayKey(key)) {
      if (raw === null || replaceSettings) {
        if (raw === JSON.stringify(incoming)) result.unchanged++;
        else { result.settings++; result.changes[key] = JSON.stringify(incoming); }
      } else if (raw === JSON.stringify(incoming)) result.unchanged++;
      else result.conflicts++;
      continue;
    }
    let existing: unknown = [];
    if (raw !== null) {
      try { existing = JSON.parse(raw); } catch { throw new Error('A local record could not be read.'); }
      if (!validValue(key, existing)) throw new Error('A local record could not be merged.');
    }
    const merged = [...existing as { id: string }[]];
    const byId = new Map(merged.map(item => [item.id, JSON.stringify(item)]));
    for (const item of incoming as { id: string }[]) {
      const serialized = JSON.stringify(item);
      if (byId.has(item.id)) {
        if (byId.get(item.id) === serialized) result.unchanged++;
        else result.conflicts++;
      } else {
        merged.push(item); byId.set(item.id, serialized); result.additions++;
      }
    }
    if (merged.length !== (existing as unknown[]).length) result.changes[key] = JSON.stringify(merged);
  }
  return result;
}
export function applyMerge(store: RecordStore, backup: Backup, replaceSettings: boolean): MergePreview {
  const preview = previewMerge(store, backup, replaceSettings);
  const previous = new Map<string, string | null>();
  try {
    for (const [key, value] of Object.entries(preview.changes)) {
      previous.set(key, store.getItem(key));
      store.setItem(key, value);
    }
  } catch {
    for (const [key, value] of previous) {
      if (value === null) store.removeItem(key);
      else store.setItem(key, value);
    }
    throw new Error('Import failed. Check available device storage.');
  }
  return preview;
}
