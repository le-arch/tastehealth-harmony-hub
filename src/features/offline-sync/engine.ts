import {
  type BackupGroup, type RecordStore, createBackup, groupForKey, isArrayKey,
} from '../record-transfer/backup';

type Value = Record<string, unknown> | null;
export interface Entity { key: string; recordId: string | null; value: Value }
export interface Change extends Entity { id: string; before: Value }
export interface SyncState {
  version: 1; groups: BackupGroup[]; baseline: Record<string, Entity>;
  pending: Record<string, Change>; received: string[];
  exportedChanges?: Change[];
}
export interface SyncPackage { format: 'tastehealth-changes'; version: 1; createdAt: string; changes: Change[] }
export type Decision = 'local' | 'incoming';
export const entityKey = (key: string, id: string | null) => JSON.stringify([key, id]);
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

function capture(store: RecordStore, groups: BackupGroup[]): Record<string, Entity> {
  const records = createBackup(store, groups).records;
  const entities: Record<string, Entity> = {};
  for (const [key, value] of Object.entries(records)) {
    if (isArrayKey(key)) {
      for (const item of value as Record<string, unknown>[]) {
        const recordId = item.id as string;
        entities[entityKey(key, recordId)] = { key, recordId, value: item };
      }
    } else entities[entityKey(key, null)] = { key, recordId: null, value: value as Value };
  }
  return entities;
}

export function startSync(store: RecordStore, groups: BackupGroup[], id: () => string): SyncState {
  const state: SyncState = { version: 1, groups: [...groups], baseline: {}, pending: {}, received: [] };
  return scanChanges(store, state, id);
}

export function scanChanges(store: RecordStore, state: SyncState, id: () => string): SyncState {
  const current = capture(store, state.groups);
  const pending = { ...state.pending };
  let changed = false;
  for (const token of new Set([...Object.keys(state.baseline), ...Object.keys(current)])) {
    const old = state.baseline[token], next = current[token];
    if (equal(old?.value ?? null, next?.value ?? null)) continue;
    changed = true;
    const before = pending[token] ? pending[token].before : old?.value ?? null;
    const entity = next || old;
    const value = next?.value ?? null;
    if (equal(before, value)) delete pending[token];
    else pending[token] = { ...entity, id: id(), before, value };
  }
  return changed ? { ...state, baseline: current, pending } : state;
}

export function makePackage(state: SyncState, now = new Date()): SyncPackage {
  return { format: 'tastehealth-changes', version: 1, createdAt: now.toISOString(), changes: Object.values(state.pending) };
}
/** Split large queues into independently transferable files. */
export function makeBatch(state: SyncState, maxBytes = 15 * 1024 * 1024): SyncPackage {
  const pkg = makePackage(state);
  const changes = pkg.changes;
  pkg.changes = [];
  const encoder = new TextEncoder();
  let size = encoder.encode(JSON.stringify(pkg)).length;
  for (const change of changes) {
    const extra = encoder.encode(JSON.stringify(change)).length + (pkg.changes.length ? 1 : 0);
    if (size + extra > maxBytes) {
      if (!pkg.changes.length) throw new Error('A single record exceeds the file size limit.');
      break;
    }
    pkg.changes.push(change); size += extra;
  }
  return pkg;
}

export function parsePackage(text: string): SyncPackage {
  const pkg: unknown = JSON.parse(text);
  if (!object(pkg) || pkg.format !== 'tastehealth-changes' || pkg.version !== 1 ||
    typeof pkg.createdAt !== 'string' || !Number.isFinite(Date.parse(pkg.createdAt)) || !Array.isArray(pkg.changes)) {
    throw new Error('Unsupported change file.');
  }
  const tokens = new Set<string>(), ids = new Set<string>();
  for (const change of pkg.changes) {
    if (!object(change) || typeof change.id !== 'string' || !change.id ||
      typeof change.key !== 'string' || !groupForKey(change.key) ||
      (isArrayKey(change.key) ? typeof change.recordId !== 'string' || !change.recordId : change.recordId !== null)) {
      throw new Error('Invalid change.');
    }
    for (const value of [change.before, change.value]) {
      if (value !== null && (!object(value) || (isArrayKey(change.key) && value.id !== change.recordId))) {
        throw new Error('Invalid record.');
      }
    }
    const token = entityKey(change.key, change.recordId as string | null);
    if (tokens.has(token) || ids.has(change.id)) throw new Error('Duplicate change.');
    tokens.add(token); ids.add(change.id);
  }
  return pkg as unknown as SyncPackage;
}

export function comparePackage(state: SyncState, pkg: SyncPackage) {
  return pkg.changes.map(change => {
    const token = entityKey(change.key, change.recordId);
    const local = state.baseline[token]?.value ?? null;
    const status = !state.groups.includes(groupForKey(change.key)!) ? 'excluded'
      : state.received.includes(change.id) ? 'received'
      : equal(local, change.value) ? 'same'
      : equal(local, change.before) ? 'apply' : 'conflict';
    return { change, token, local, status };
  });
}
export function reviewSignature(state: SyncState, pkg: SyncPackage) {
  return JSON.stringify(comparePackage(state, pkg).map(({ change, status, local }) => [change.id, status, local]));
}

export function applyPackage(store: RecordStore, state: SyncState, pkg: SyncPackage,
  decisions: Record<string, Decision>, id: () => string): SyncState {
  const comparisons = comparePackage(state, pkg);
  if (comparisons.some(c => c.status === 'conflict' && !decisions[c.change.id])) throw new Error('Resolve every conflict first.');
  const pending = { ...state.pending };
  const received = new Set(state.received);
  const writes: Record<string, unknown> = {};
  for (const { change, token, local, status } of comparisons) {
    if (status === 'excluded' || status === 'received') continue;
    if (status === 'conflict' && decisions[change.id] === 'local') {
      pending[token] = { ...change, id: id(), before: change.value, value: local };
    } else {
      if (status !== 'same') {
        if (isArrayKey(change.key)) {
          const list = (writes[change.key] ?? JSON.parse(store.getItem(change.key) || '[]')) as Record<string, unknown>[];
          if (!Array.isArray(list)) throw new Error('Local records could not be read.');
          const updated = list.filter(item => item.id !== change.recordId);
          if (change.value !== null) updated.push(change.value);
          writes[change.key] = updated;
        } else writes[change.key] = change.value;
      }
      delete pending[token];
    }
    received.add(change.id);
  }
  const previous = new Map<string, string | null>();
  try {
    for (const [key, value] of Object.entries(writes)) {
      previous.set(key, store.getItem(key));
      if (value === null) store.removeItem(key); else store.setItem(key, JSON.stringify(value));
    }
  } catch {
    for (const [key, value] of previous) {
      if (value === null) store.removeItem(key); else store.setItem(key, value);
    }
    throw new Error('Could not save imported records.');
  }
  return { ...state, baseline: capture(store, state.groups), pending, received: [...received] };
}

export function acknowledge(state: SyncState, ids: string[]): SyncState {
  const delivered = new Set(ids);
  return { ...state, pending: Object.fromEntries(Object.entries(state.pending).filter(([, c]) => !delivered.has(c.id))) };
}

/** Rebase edits made after a file was exported onto the version the peer received. */
export function acknowledgeBatch(state: SyncState, changes: Change[], id: () => string): SyncState {
  const pending = { ...state.pending };
  for (const sent of changes) {
    const token = entityKey(sent.key, sent.recordId);
    const current = state.baseline[token]?.value ?? null;
    if (equal(current, sent.value)) delete pending[token];
    else pending[token] = { key: sent.key, recordId: sent.recordId, id: id(), before: sent.value, value: current };
  }
  return { ...state, pending, exportedChanges: [] };
}

export function queueAll(state: SyncState, id: () => string): SyncState {
  const pending = { ...state.pending };
  for (const [token, entity] of Object.entries(state.baseline)) {
    if (!pending[token]) pending[token] = { ...entity, id: id(), before: null };
  }
  return { ...state, pending };
}
