import { type BackupGroup } from '../record-transfer/backup';
import {
  type SyncState, type SyncPackage, type Decision, type Change, startSync, scanChanges, applyPackage,
  acknowledgeBatch, queueAll, reviewSignature,
} from './engine';

interface Envelope { revision: number; state: SyncState | null }
const DB_NAME = 'tastehealth-offline-sync';
const STORE = 'state';
let database: Promise<IDBDatabase> | undefined;
let work: Promise<unknown> = Promise.resolve();
const id = () => crypto.randomUUID();

function openDatabase(): Promise<IDBDatabase> {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
    request.onblocked = () => { database = undefined; reject(new Error('Local sync storage is busy.')); };
  });
  return database;
}
async function read(): Promise<Envelope> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get('current');
    request.onsuccess = () => resolve(request.result || { revision: 0, state: null });
    request.onerror = () => reject(request.error);
  });
}
async function save(previous: Envelope, state: SyncState | null): Promise<boolean> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    let saved = false;
    const request = store.get('current');
    request.onsuccess = () => {
      const current: Envelope = request.result || { revision: 0, state: null };
      if (current.revision === previous.revision) {
        store.put({ revision: previous.revision + 1, state }, 'current'); saved = true;
      }
    };
    tx.oncomplete = () => resolve(saved);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Local sync storage failed.'));
  });
}
function serial<T>(task: () => Promise<T>): Promise<T> {
  const result = work.then(task, task);
  work = result.catch(() => undefined);
  return result;
}
function notify() { window.dispatchEvent(new Event('tastehealth:sync-changed')); }
async function update(transform: (state: SyncState | null) => SyncState | null, scan = true) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const previous = await read();
    const scanned = previous.state && scan ? scanChanges(localStorage, previous.state, id) : previous.state;
    const next = transform(scanned);
    if (next === previous.state) return next;
    if (await save(previous, next)) { notify(); return next; }
  }
  throw new Error('Local sync changed in another tab. Try again.');
}
export const syncService = {
  get: () => serial(async () => (await read()).state),
  scan: () => serial(() => update(state => state)),
  start: (groups: BackupGroup[]) => serial(() => update(state => {
    if (state) throw new Error('Sync is already enabled.');
    return startSync(localStorage, groups, id);
  }, false)),
  stop: () => serial(() => update(() => null, false)),
  queueAll: () => serial(() => update(state => state ? queueAll(state, id) : state)),
  exported: (changes: Change[]) => serial(() => update(state => state ? { ...state, exportedChanges: changes } : state)),
  acknowledge: () => serial(() => update(state => state ? acknowledgeBatch(state, state.exportedChanges || [], id) : state)),
  import: (pkg: SyncPackage, decisions: Record<string, Decision>, expected: string) => serial(async () => {
    // Apply once. If another tab updated the queue, the next scan recovers local changes.
    const previous = await read();
    if (!previous.state) throw new Error('Enable local sync first.');
    const scanned = scanChanges(localStorage, previous.state, id);
    if (reviewSignature(scanned, pkg) !== expected) throw new Error('Local records changed. Review the file again.');
    const next = applyPackage(localStorage, scanned, pkg, decisions, id);
    if (!(await save(previous, next))) throw new Error('Another tab changed the queue. Review the records again.');
    notify(); return next;
  }),
};
