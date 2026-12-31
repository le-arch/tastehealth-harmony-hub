import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Footprints } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getLS, setLS, LS_KEYS, type ExerciseEntry } from '@/utils/localStorage';
import { getHealthSnapshot } from '@/features/health-connect/healthConnect';
import { shiftDay } from '@/features/daily-health/summary';
import {
  activityDays, periodSummary, todayKey, currentWeekStart, ACTIVITY_GOALS_KEY, DEFAULT_ACTIVITY_GOALS,
  type ActivityGoals, type TrendMetric,
} from './analytics';

const metrics: { key: TrendMetric; label: string; unit: string }[] = [
  { key: 'steps', label: 'Steps', unit: 'steps' },
  { key: 'minutes', label: 'Exercise', unit: 'min' },
  { key: 'sleep', label: 'Latest sleep session', unit: 'min' },
  { key: 'heartRate', label: 'Latest heart rate', unit: 'bpm' },
  { key: 'weight', label: 'Latest weight', unit: 'kg' },
];
const number = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value);

export default function ActivityInsights() {
  const [goals, setGoals] = useState(() => getLS<ActivityGoals>(ACTIVITY_GOALS_KEY, DEFAULT_ACTIVITY_GOALS));
  const [stepsInput, setStepsInput] = useState(String(goals.dailySteps ?? ''));
  const [minutesInput, setMinutesInput] = useState(String(goals.weeklyMinutes ?? ''));
  const [source, setSource] = useState<ActivityGoals['workoutSource']>(goals.workoutSource);
  const [metric, setMetric] = useState<TrendMetric>('steps');
  const [range, setRange] = useState<7 | 14>(7);
  const [message, setMessage] = useState('');
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    window.addEventListener('tastehealth:records-changed', update);
    window.addEventListener('storage', update);
    window.addEventListener('focus', update);
    const timer = window.setInterval(update, 60_000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('tastehealth:records-changed', update);
      window.removeEventListener('storage', update);
      window.removeEventListener('focus', update);
    };
  }, []);

  const today = todayKey();
  const snapshot = getHealthSnapshot();
  const days = activityDays(today, snapshot, getLS<ExerciseEntry[]>(LS_KEYS.EXERCISE_LOG, []), goals.workoutSource);
  const selected = metrics.find(m => m.key === metric)!;
  const recent = periodSummary(days.slice(7), metric);
  const previous = periodSummary(days.slice(0, 7), metric);
  const week = days.filter(d => d.day >= currentWeekStart(today));
  const weekMinutes = periodSummary(week, 'minutes').total;
  const steps = days[13].steps;
  const chart = days.slice(-range);
  const max = Math.max(1, ...chart.map(d => d[metric] ?? 0));
  const saveGoals = () => {
    const parse = (value: string) => value.trim() === '' ? null : Number(value);
    const dailySteps = parse(stepsInput), weeklyMinutes = parse(minutesInput);
    if ((dailySteps !== null && (!Number.isInteger(dailySteps) || dailySteps <= 0 || dailySteps > 100000)) ||
      (weeklyMinutes !== null && (!Number.isFinite(weeklyMinutes) || weeklyMinutes <= 0 || weeklyMinutes > 10080))) {
      setMessage('Enter a positive step goal up to 100,000 and a weekly minute goal up to 10,080, or leave either blank.');
      return;
    }
    const next = { dailySteps, weeklyMinutes, workoutSource: source };
    setGoals(next); setLS(ACTIVITY_GOALS_KEY, next); setMessage('Activity goals saved.');
  };
  return <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5 text-primary" />Activity and health trends</CardTitle>
      <CardDescription>Review recorded activity and wearable measurements over time.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <GoalProgress label="Daily steps" value={steps} goal={goals.dailySteps} unit="steps" />
        <GoalProgress label="Exercise this week" value={weekMinutes} goal={goals.weeklyMinutes} unit="min" />
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {metrics.map(m => <Button key={m.key} size="sm" variant={metric === m.key ? 'default' : 'outline'} onClick={() => setMetric(m.key)}>{m.label}</Button>)}
        </div>
        <div className="flex gap-2">
          {([7, 14] as const).map(n => <Button key={n} size="sm" variant={range === n ? 'secondary' : 'ghost'} onClick={() => setRange(n)}>{n} days</Button>)}
        </div>
        <div className="flex h-36 items-end gap-1 border-b pb-1" role="img" aria-label={chart.map(d => `${d.day}: ${d[metric] === null ? 'no record' : number(d[metric]!)}`).join('; ')}>
          {chart.map(d => <div key={d.day} className="flex h-full min-w-0 flex-1 items-end" title={`${d.day}: ${d[metric] === null ? 'No record' : number(d[metric]!) + ' ' + selected.unit}`}>
            <div className={d[metric] === null ? 'w-full rounded bg-muted' : 'w-full rounded bg-primary'}
              style={{ height: d[metric] === null ? '3px' : `${Math.max(2, d[metric]! / max * 100)}%` }} />
          </div>)}
        </div>
        <div className="flex justify-between text-xs text-muted-foreground"><span>{chart[0].day}</span><span>{today}</span></div>
        <p className="text-sm">Last 7 days · {recent.average === null ? 'No records' : `${number(recent.average)} ${selected.unit} average across ${recent.days} recorded days`}.</p>
        {recent.average !== null && previous.average !== null && <p className="text-sm text-muted-foreground">
          Previous 7 days · {number(previous.average)} {selected.unit} average across {previous.days} recorded days.
        </p>}
        <p className="text-xs text-muted-foreground">Missing days are excluded. Sleep shows the latest session ending that day. Heart rate and weight show the latest daily reading.</p>
      </div>
      <div className="rounded-lg border p-3 text-sm">
        <p className="font-medium">Your activity insight</p>
        <p className="mt-1 text-muted-foreground">
          {steps !== null && goals.dailySteps
            ? steps >= goals.dailySteps ? 'You reached your step goal today.' : `${number(goals.dailySteps - steps)} steps remain toward your daily goal.`
            : weekMinutes !== null && goals.weeklyMinutes
              ? `${number(weekMinutes)} of ${number(goals.weeklyMinutes)} exercise minutes recorded this week.`
              : 'Set an activity goal or import wearable records to see progress here.'}
        </p>
      </div>
      {!!snapshot?.workouts?.length && <div className="space-y-2">
        <h3 className="font-medium">Recent wearable workouts</h3>
        {snapshot.workouts.slice().sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate)).slice(0, 10).map((workout, index) =>
          <div key={workout.platformId || workout.startDate + index} className="flex flex-wrap justify-between gap-2 rounded-lg border p-3 text-sm">
            <div><p className="font-medium">{workout.workoutType.replace(/([A-Z])/g, ' $1')}</p>
              <p className="text-xs text-muted-foreground">{new Date(workout.startDate).toLocaleString()}{workout.sourceName ? ' · ' + workout.sourceName : ''}</p></div>
            <span>{number(workout.duration / 60)} min</span>
          </div>)}
        <p className="text-xs text-muted-foreground">Imported sessions may overlap across apps. Exercise totals merge overlapping time when the wearable source is selected.</p>
      </div>}
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">Set activity goals</summary>
        <div className="mt-3 space-y-3">
          <div><Label htmlFor="activity-steps">Daily steps</Label><Input id="activity-steps" type="number" min="1" max="100000" value={stepsInput} onChange={e => setStepsInput(e.target.value)} placeholder="Optional" /></div>
          <div><Label htmlFor="activity-minutes">Weekly exercise minutes</Label><Input id="activity-minutes" type="number" min="1" max="10080" value={minutesInput} onChange={e => setMinutesInput(e.target.value)} placeholder="Optional" /></div>
          <div><Label htmlFor="activity-source">Exercise data source</Label>
            <select id="activity-source" className="mt-1 block w-full rounded-md border bg-background p-2" value={source} onChange={e => setSource(e.target.value as ActivityGoals['workoutSource'])}>
              <option value="manual">TasteHealth exercise log</option><option value="wearable">Health Connect workouts</option>
            </select>
          </div>
          <Button onClick={saveGoals}>Save goals</Button>
          {message && <p role="status" className="text-sm">{message}</p>}
        </div>
      </details>
      <Link className="inline-flex items-center gap-2 text-sm text-primary underline" to="/settings"><Footprints className="h-4 w-4" />Manage wearable imports</Link>
    </CardContent>
  </Card>;
}

function GoalProgress({ label, value, goal, unit }: { label: string; value: number | null; goal: number | null; unit: string }) {
  return <div className="rounded-lg border p-3">
    <p className="text-sm font-medium">{label}</p>
    <p className="my-1 text-xl font-semibold">{value === null ? '—' : number(value)} <span className="text-xs font-normal">{unit}</span></p>
    {goal !== null && <>
      <div className="h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${value === null ? 0 : Math.min(100, value / goal * 100)}%` }} /></div>
      <p className="mt-1 text-xs text-muted-foreground">Goal · {number(goal)} {unit}</p>
    </>}
    {value === null && <p className="text-xs text-muted-foreground">No record</p>}
  </div>;
}
