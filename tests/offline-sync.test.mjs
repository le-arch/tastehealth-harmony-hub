import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({
  stdin: { contents: "export * from './src/features/offline-sync/engine';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
function store(initial = {}) {
  const data = new Map(Object.entries(initial).map(([key, value]) => [key, JSON.stringify(value)]));
  return {
    get length() { return data.size; }, key: i => [...data.keys()][i] ?? null,
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k),
  };
}
let seq = 0;
const id = () => 'change-' + ++seq;
test('coalesces edits before delivery and keeps the original base', () => {
  const local = store({ th_sleep_log: [{ id: 'a', hours: 7 }] });
  let state = api.startSync(local, ['logs'], id);
  local.setItem('th_sleep_log', JSON.stringify([{ id: 'a', hours: 8 }]));
  state = api.scanChanges(local, state, id);
  const change = Object.values(state.pending)[0];
  assert.equal(change.before, null);
  assert.equal(change.value.hours, 8);
  assert.equal(Object.keys(state.pending).length, 1);
});
test('exchanges changes, detects conflicts and keeps an explicit local choice', () => {
  const a = store({ th_sleep_log: [{ id: 'a', hours: 7 }] }), b = store();
  let sa = api.startSync(a, ['logs'], id), sb = api.startSync(b, ['logs'], id);
  const initial = api.makePackage(sa);
  sb = api.applyPackage(b, sb, api.parsePackage(JSON.stringify(initial)), {}, id);
  sa = api.acknowledge(sa, initial.changes.map(c => c.id));
  assert.equal(JSON.parse(b.getItem('th_sleep_log'))[0].hours, 7);
  a.setItem('th_sleep_log', JSON.stringify([{ id: 'a', hours: 8 }]));
  b.setItem('th_sleep_log', JSON.stringify([{ id: 'a', hours: 6 }]));
  sa = api.scanChanges(a, sa, id); sb = api.scanChanges(b, sb, id);
  const pkg = api.makePackage(sa);
  assert.equal(api.comparePackage(sb, pkg)[0].status, 'conflict');
  assert.throws(() => api.applyPackage(b, sb, pkg, {}, id));
  sb = api.applyPackage(b, sb, pkg, { [pkg.changes[0].id]: 'local' }, id);
  assert.equal(JSON.parse(b.getItem('th_sleep_log'))[0].hours, 6);
  assert.equal(Object.values(sb.pending)[0].before.hours, 8);
  assert.equal(api.comparePackage(sb, pkg)[0].status, 'received');
});
test('propagates deletions and preserves changes made after export', () => {
  const a = store({ th_sleep_log: [{ id: 'a', hours: 7 }] }), b = store();
  let sa = api.startSync(a, ['logs'], id), sb = api.startSync(b, ['logs'], id);
  const first = api.makePackage(sa);
  sb = api.applyPackage(b, sb, first, {}, id);
  sa = api.acknowledge(sa, first.changes.map(c => c.id));
  a.setItem('th_sleep_log', '[]');
  sa = api.scanChanges(a, sa, id);
  const deletion = api.makePackage(sa);
  sb = api.applyPackage(b, sb, deletion, {}, id);
  assert.deepEqual(JSON.parse(b.getItem('th_sleep_log')), []);
  a.setItem('th_sleep_log', JSON.stringify([{ id: 'a', hours: 9 }]));
  sa = api.scanChanges(a, sa, id);
  sa = api.acknowledge(sa, deletion.changes.map(c => c.id));
  assert.equal(Object.keys(sa.pending).length, 1);
});
test('rejects invalid files and respects selected groups and batch limits', () => {
  assert.throws(() => api.parsePackage('{"format":"wrong"}'));
  const s = store({ th_sleep_log: [{ id: 'a', hours: 8 }, { id: 'b', hours: 7 }] });
  const state = api.startSync(s, ['logs'], id);
  const pkg = api.makePackage(state);
  const excluded = api.startSync(store(), ['meals'], id);
  assert.equal(api.comparePackage(excluded, pkg)[0].status, 'excluded');
  const batch = api.makeBatch(state, 300);
  assert.ok(batch.changes.length >= 1);
  assert.ok(Buffer.byteLength(JSON.stringify(batch)) <= 300);
});
test('rebases edits and deletions made after export on the delivered version', () => {
  const local = store({ th_sleep_log: [{ id: 'a', hours: 7 }] });
  let state = api.startSync(local, ['logs'], id);
  const sent = api.makePackage(state).changes;
  local.setItem('th_sleep_log', '[]');
  state = api.scanChanges(local, state, id);
  state = api.acknowledgeBatch(state, sent, id);
  const deletion = Object.values(state.pending)[0];
  assert.equal(deletion.before.hours, 7);
  assert.equal(deletion.value, null);
});
