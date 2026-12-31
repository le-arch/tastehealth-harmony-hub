import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({
  stdin: { contents: "export * from './src/features/record-transfer/backup';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
function store(initial = {}) {
  const data = new Map(Object.entries(initial).map(([key, value]) => [key, JSON.stringify(value)]));
  return {
    get length() { return data.size; }, key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key),
  };
}
test('exports only selected groups and excludes unrelated storage', () => {
  const source = store({ th_sleep_log: [{ id: 'a', hours: 8 }], th_profile: { age: '30' }, unrelated: { value: 1 } });
  const backup = api.createBackup(source, ['logs']);
  assert.deepEqual(Object.keys(backup.records), ['th_sleep_log']);
  assert.equal(api.parseBackup(JSON.stringify(backup)).version, 1);
});
test('merges new records while keeping local conflicts and settings by default', () => {
  const source = store({ th_sleep_log: [{ id: 'a', hours: 7 }, { id: 'b', hours: 8 }], th_profile: { age: '31' } });
  const target = store({ th_sleep_log: [{ id: 'a', hours: 6 }], th_profile: { age: '30' } });
  const backup = api.createBackup(source, ['logs', 'profile']);
  const preview = api.applyMerge(target, backup, false);
  assert.equal(preview.additions, 1);
  assert.equal(preview.conflicts, 2);
  assert.equal(JSON.parse(target.getItem('th_sleep_log'))[0].hours, 6);
  assert.equal(JSON.parse(target.getItem('th_profile')).age, '30');
  api.applyMerge(target, backup, true);
  assert.equal(JSON.parse(target.getItem('th_profile')).age, '31');
});
test('rejects unsupported files and preserves dated meal records', () => {
  assert.throws(() => api.parseBackup('{"format":"other"}'));
  const backup = api.createBackup(store({ 'th_daily_meals_2026-12-31': [{ id: 'meal' }] }), ['meals']);
  assert.equal(api.previewMerge(store(), backup, false).additions, 1);
  backup.records.unrelated = {};
  assert.throws(() => api.parseBackup(JSON.stringify(backup)));
});
