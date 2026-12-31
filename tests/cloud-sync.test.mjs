import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({
  stdin: { contents: `
    export * from './src/features/cloud-sync/service';
    export * from './src/features/cloud-sync/transport';
    export * from './src/features/offline-sync/engine';
  `, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', write: false,
  external: ['@/integrations/supabase/client'],
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
function setup() {
  const data = new Map([['th_sleep_log', JSON.stringify([{ id: 'a', hours: 7 }])]]);
  globalThis.localStorage = {
    get length() { return data.size; }, key: i => [...data.keys()][i] ?? null,
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k),
  };
  globalThis.window = new EventTarget();
  let envelope = { revision: 0, state: null };
  const repo = {
    read: async () => structuredClone(envelope),
    save: async (old, state) => {
      if (old.revision !== envelope.revision) return false;
      envelope = { revision: old.revision + 1, state: structuredClone(state) }; return true;
    },
  };
  let scope = 'account-a', calls = 0, incoming = [];
  const transport = {
    connect: async () => ({ scope }),
    exchange: async (expected, groups, cursor, outgoing) => {
      calls++; assert.equal(expected, scope);
      return { scope, cursor: 'cursor-' + calls, acceptedIds: outgoing.changes.map(c => c.id),
        incoming: { format: 'tastehealth-changes', version: 1, createdAt: new Date().toISOString(), changes: incoming } };
    },
  };
  return { repo, transport, calls: () => calls, setScope: s => scope = s, setIncoming: c => incoming = c };
}
test('exchanges only after opt-in and pauses when the account changes', async () => {
  const env = setup(), sync = api.createCloudCoordinator(env.transport, env.repo);
  assert.equal(await sync.exchange(), null);
  assert.equal(env.calls(), 0);
  await sync.enable(['logs']);
  env.setScope('account-b');
  await assert.rejects(sync.exchange(), /account changed/);
  assert.equal(env.calls(), 0);
  env.setScope('account-a');
  const result = await sync.exchange();
  assert.equal(Object.keys(result.sync.pending).length, 0);
  assert.equal(result.cursor, 'cursor-1');
});
test('stages remote changes and advances the cursor after review', async () => {
  const env = setup(), sync = api.createCloudCoordinator(env.transport, env.repo);
  await sync.enable(['logs']);
  await sync.exchange();
  env.setIncoming([{ id: 'remote-1', key: 'th_sleep_log', recordId: 'a', before: { id: 'a', hours: 7 }, value: { id: 'a', hours: 8 } }]);
  const state = await sync.exchange();
  assert.ok(state.inbox);
  assert.equal(state.cursor, 'cursor-1');
  assert.equal(JSON.parse(localStorage.getItem('th_sleep_log'))[0].hours, 7);
  const applied = await sync.apply({}, api.reviewSignature(state.sync, state.inbox.incoming));
  assert.equal(applied.cursor, 'cursor-2');
  assert.equal(JSON.parse(localStorage.getItem('th_sleep_log'))[0].hours, 8);
});
test('rejects acknowledgements for changes that were never sent', () => {
  assert.throws(() => api.parseReply({ version: 1, scope: 'a', cursor: 'x', acceptedIds: ['unknown'] },
    { format: 'tastehealth-changes', version: 1, createdAt: new Date().toISOString(), changes: [] }));
});
test('retains stable queued changes when an exchange fails', async () => {
  const env = setup(), sync = api.createCloudCoordinator(env.transport, env.repo);
  await sync.enable(['logs']);
  await sync.exchange();
  localStorage.setItem('th_sleep_log', JSON.stringify([{ id: 'a', hours: 9 }]));
  const exchange = env.transport.exchange;
  let attemptedId;
  env.transport.exchange = async (_scope, _groups, _cursor, outgoing) => {
    attemptedId = outgoing.changes[0].id;
    throw new Error('Offline');
  };
  await assert.rejects(sync.exchange(), /Offline/);
  const saved = await sync.get();
  assert.equal(Object.values(saved.sync.pending)[0].id, attemptedId);
  env.transport.exchange = exchange;
  const result = await sync.exchange();
  assert.equal(Object.keys(result.sync.pending).length, 0);
});
