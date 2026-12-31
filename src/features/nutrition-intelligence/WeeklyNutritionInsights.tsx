import { useEffect, useState } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getLS, LS_KEYS, type CalorieEntry } from '@/utils/localStorage';
import { recordDay } from '@/features/daily-health/summary';

export default function WeeklyNutritionInsights() {
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    window.addEventListener('tastehealth:records-changed', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('tastehealth:records-changed', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  const start = startOfWeek(new Date(), { weekStartsOn: 1 });
  const entries = getLS<CalorieEntry[]>(LS_KEYS.CALORIE_LOG, []);
  const today = format(new Date(), 'yyyy-MM-dd');
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const key = format(date, 'yyyy-MM-dd');
    const logs = entries.filter(e => recordDay(e.date) === key && Number.isFinite(e.calories) && e.calories >= 0);
    return { key, label: format(date, 'EEE'), calories: logs.reduce((n, e) => n + e.calories, 0), logs };
  }).filter(day => day.key <= today);
  const logged = days.filter(day => day.logs.length);
  const average = logged.length ? Math.round(logged.reduce((sum, day) => sum + day.calories, 0) / logged.length) : null;
  const max = Math.max(1, ...days.map(day => day.calories));
  const nutrientLogs = logged.flatMap(day => day.logs).filter(e => e.nutrients && Object.values(e.nutrients).every(Number.isFinite));
  const protein = nutrientLogs.reduce((sum, entry) => sum + (entry.nutrients?.protein || 0), 0);
  return <Card>
    <CardHeader><CardTitle>Weekly nutrition insights</CardTitle>
      <CardDescription>Week starting {format(start, 'PPP')} · based on recorded meals</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Days with entries</p><p className="text-xl font-semibold">{logged.length}/{days.length}</p></div>
        <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Average on logged days</p><p className="text-xl font-semibold">{average === null ? '—' : `~${average} kcal`}</p></div>
      </div>
      <div className="space-y-2">
        {days.map(day => <div key={day.key} className="flex items-center gap-3 text-xs">
          <span className="w-9">{day.label}</span>
          <div className="h-3 flex-1 rounded bg-muted"><div className="h-3 rounded bg-primary" style={{ width: `${day.calories / max * 100}%` }} /></div>
          <span className="w-20 text-right">{day.logs.length ? `${Math.round(day.calories)} kcal` : 'No entry'}</span>
        </div>)}
      </div>
      {nutrientLogs.length > 0 && <p className="text-sm">Protein recorded · ~{Math.round(protein)} g across {nutrientLogs.length} meal entries.</p>}
      <p className="text-xs text-muted-foreground">Missing entries are excluded from the average. Recorded totals may be incomplete and estimates vary with portions.</p>
    </CardContent>
  </Card>;
}
