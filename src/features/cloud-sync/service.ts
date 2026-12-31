import type { BackupGroup } from '../record-transfer/backup';
import { groupForKey } from '../record-transfer/backup';
import {
  type Decision, type SyncPackage, startSync, scanChanges, makeBatch, acknowledgeBatch,
  applyPackage, reviewSignature, comparePackage,
} from '../offline-sync/engine';
import { type CloudTransport, cloudTransport } from './transport';
import { type CloudState, readCloud, saveCloud } from './store';

const id = () => crypto.randomUUID();
let work: Promise<unknown> = Promise.resolve();
function serial<T>(task: () => Promise<T>) {
  const result = work.then(task, task);
  work = result.catch(() => undefined);
  return result;
}
function notify() { window.dispatchEvent(new Event('tastehealth:cloud-changed')); }
interface CloudRepository { read: typeof readCloud; save: typeof saveCloud }
export function createCloudCoordinator(transport: CloudTransport, repository: CloudRepository = { read: readCloud, save: saveCloud }) {
  async function persist(previous: Awaited<ReturnType<typeof readCloud>>, next: CloudState | null) {
    if (!(await repository.save(previous, next))) throw new Error('Cloud sync changed in another tab. Try again.');
    notify();
  }
  return {
    get: () => serial(async () => (await repository.read()).state),
    check: () => transport.connect(),
    enable: (groups: BackupGroup[]) => serial(async () => {
      if (!groups.length) throw new Error('Choose at least one record group.');
      const previous = await repository.read();
      if (previous.state) throw new Error('Cloud sync is already enabled.');
      const { scope } = await transport.connect();
      const next: CloudState = {
        scope, sync: startSync(localStorage, groups, id), cursor: null, lastExchange: null, inbox: null,
      };
      await persist(previous, next);
      return next;
    }),
    disconnect: () => serial(async () => {
      const previous = await repository.read();
      await persist(previous, null);
    }),
    exchange: () => serial(async () => {
      let previous = await repository.read();
      if (!previous.state) return null;
      const sync = scanChanges(localStorage, previous.state.sync, id);
      if (sync !== previous.state.sync) {
        await persist(previous, { ...previous.state, sync });
        previous = await repository.read();
        if (!previous.state) return null;
      }
      const state = previous.state!;
      if (state.inbox) return state;
      const connection = await transport.connect();
      if (connection.scope !== state.scope) throw new Error('The cloud account changed. Disconnect before using another account.');
      const outgoing = makeBatch(state.sync);
      const reply = await transport.exchange(state.scope, state.sync.groups, state.cursor, outgoing);
      if (reply.scope !== state.scope) throw new Error('The cloud account changed. Sync is paused.');
      if (reply.incoming.changes.some(c => !state.sync.groups.includes(groupForKey(c.key)!))) {
        throw new Error('The cloud returned records outside your selected groups.');
      }
      const accepted = new Set(reply.acceptedIds);
      const sent = outgoing.changes.filter(c => accepted.has(c.id));
      const acknowledged = acknowledgeBatch(state.sync, sent, id);
      // Do not reapply the exact changes that the server just accepted.
      const incoming: SyncPackage = {
        ...reply.incoming, changes: reply.incoming.changes.filter(c => !accepted.has(c.id)),
      };
      const needsReview = comparePackage(acknowledged, incoming).some(c => c.status === 'apply' || c.status === 'conflict');
      const next: CloudState = {
        ...state, sync: acknowledged, lastExchange: new Date().toISOString(),
        cursor: needsReview ? state.cursor : reply.cursor,
        inbox: needsReview ? { incoming, cursor: reply.cursor } : null,
      };
      await persist(previous, next);
      return next;
    }),
    apply: (decisions: Record<string, Decision>, expected: string) => serial(async () => {
      const previous = await repository.read();
      if (!previous.state?.inbox) throw new Error('No cloud updates are waiting.');
      const state = previous.state;
      const scanned = scanChanges(localStorage, state.sync, id);
      const inbox = state.inbox!;
      if (reviewSignature(scanned, inbox.incoming) !== expected) throw new Error('Local records changed. Review the updates again.');
      const sync = applyPackage(localStorage, scanned, inbox.incoming, decisions, id);
      const next = { ...state, sync, cursor: inbox.cursor, inbox: null };
      await persist(previous, next);
      window.dispatchEvent(new Event('tastehealth:records-changed'));
      return next;
    }),
    review: () => serial(async () => {
      const previous = await repository.read();
      if (!previous.state) return null;
      const sync = scanChanges(localStorage, previous.state.sync, id);
      if (sync === previous.state.sync) return previous.state;
      const next = { ...previous.state, sync };
      await persist(previous, next);
      return next;
    }),
  };
}
export const cloudSync = createCloudCoordinator(cloudTransport);

/** Apply previously downloaded, non-conflicting changes before screens mount. */
export async function applyReadyCloudUpdates() {
  const state = await cloudSync.review();
  if (!state?.inbox) return;
  const incoming = state.inbox.incoming;
  if (comparePackage(state.sync, incoming).some(c => c.status === 'conflict')) return;
  await cloudSync.apply({}, reviewSignature(state.sync, incoming));
}
