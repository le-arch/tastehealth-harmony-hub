import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: "export * from './src/features/activity-insights/analytics';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', write: false, alias: { '@': process.cwd() + '/src' },
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('keeps missing days distinct from zero and compares only recorded days', () => {
  const days = api.activityDays('2026-12-31', { importedAt: '', steps: { '2026-12-30': 0, '2026-12-31': 5000 } }, [], 'manual');
  assert.equal(days.length, 14);
  assert.equal(days[11].steps, null);
  assert.deepEqual(api.periodSummary(days.slice(7), 'steps'), { days: 2, total: 5000, average: 2500 });
});

test('merges overlapping wearable sessions and keeps manual activity separate', () => {
  const snapshot = { importedAt: '', workouts: [
    { startDate: '2026-12-31T10:00:00', endDate: '2026-12-31T11:00:00', duration: 3600 },
    { startDate: '2026-12-31T10:30:00', endDate: '2026-12-31T11:30:00', duration: 3600 },
  ] };
  const manual = [{ date: '2026-12-31', duration: 20 }];
  assert.equal(api.activityDays('2026-12-31', snapshot, manual, 'wearable')[13].minutes, 90);
  assert.equal(api.activityDays('2026-12-31', snapshot, manual, 'manual')[13].minutes, 20);
});

test('uses latest daily readings and Monday week boundaries', () => {
  const days = api.activityDays('2026-12-31', { importedAt: '', history: { weight: [
    { date: '2026-12-31T08:00:00', value: 72 }, { date: '2026-12-31T18:00:00', value: 73 },
  ] } }, [], 'manual');
  assert.equal(days[13].weight, 73);
  assert.equal(api.currentWeekStart('2026-12-31'), '2026-12-28');
});
