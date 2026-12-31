import { type SyncState, type SyncPackage } from '../offline-sync/engine';

export interface CloudState {
  scope: string; sync: SyncState; cursor: string | null; lastExchange: string | null;
  inbox: { incoming: SyncPackage; cursor: string } | null;
}
interface Envelope { revision: number; state: CloudState | null }
let dbPromise: Promise<IDBDatabase> | undefined;
function database() {
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open('tastehealth-cloud-sync', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { dbPromise = undefined; reject(request.error); };
    request.onblocked = () => { dbPromise = undefined; reject(new Error('Local cloud storage is busy.')); };
  });
  return dbPromise;
}
export async function readCloud(): Promise<Envelope> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction('state').objectStore('state').get('current');
    request.onsuccess = () => resolve(request.result || { revision: 0, state: null });
    request.onerror = () => reject(request.error);
  });
}
export async function saveCloud(previous: Envelope, state: CloudState | null): Promise<boolean> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', 'readwrite'), store = tx.objectStore('state');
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
    tx.onabort = () => reject(tx.error || new Error('Local cloud storage failed.'));
  });
}
