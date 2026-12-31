import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ChevronLeft, ChevronRight, Droplet, Dumbbell, Flame, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/contexts/LanguageContext';
import { dailySummary, localDay, shiftDay } from './summary';

export default function DailyHealthOverview() {
  const { language } = useLanguage();
  const [today, setToday] = useState(() => localDay(new Date()));
  const [day, setDay] = useState(today);
  const [, refresh] = useState(0);

  useEffect(() => {
    const update = () => refresh(value => value + 1);
    const timer = window.setInterval(() => setToday(localDay(new Date())), 60_000);
    window.addEventListener('tastehealth:records-changed', update);
    window.addEventListener('storage', update);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('tastehealth:records-changed', update);
      window.removeEventListener('storage', update);
      window.removeEventListener('focus', update);
    };
  }, []);

  useEffect(() => {
    // Follow the current day across midnight unless the user is reviewing another day.
    setDay(previous => previous === shiftDay(today, -1) ? today : previous);
  }, [today]);

  const summary = dailySummary(day);
  const metrics = [
    { key: 'calories' as const, label: 'Calories', unit: 'kcal', icon: Flame, color: 'text-orange-600' },
    { key: 'sleep' as const, label: 'Sleep', unit: 'hours', icon: Moon, color: 'text-indigo-600' },
    { key: 'exercise' as const, label: 'Exercise', unit: 'min', icon: Dumbbell, color: 'text-green-600' },
    { key: 'water' as const, label: 'Water', unit: 'cups', icon: Droplet, color: 'text-blue-600' },
  ];
  let formattedDay: string;
  try {
    formattedDay = new Intl.DateTimeFormat(language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
      .format(new Date(day + 'T12:00:00'));
  } catch {
    formattedDay = day;
  }

  return (
    <Card>
      <CardHeader className="space-y-3">
        <CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5 text-primary" />Daily health overview</CardTitle>
        <CardDescription>Your recorded activity, nutrition, sleep and water for the selected day.</CardDescription>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setDay(value => shiftDay(value, -1))}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="text-sm font-medium" aria-live="polite">{formattedDay}</span>
          <Button variant="outline" size="icon" aria-label="Next day" disabled={day >= today} onClick={() => setDay(value => shiftDay(value, 1))}><ChevronRight className="h-4 w-4" /></Button>
          {day !== today && <Button variant="ghost" size="sm" onClick={() => setDay(today)}>Today</Button>}
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metrics.map(({ key, label, unit, icon: Icon, color }) => (
            <div key={key} className="rounded-xl border bg-muted/25 p-3 sm:p-4">
              <div className="flex items-center gap-2 text-sm font-medium"><Icon className={`h-5 w-5 ${color}`} />{label}</div>
              <p className="my-2 text-xl font-semibold tabular-nums">
                {summary[key] === null ? '—' : new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(summary[key]!)}
                {summary[key] !== null && <span className="ms-1 text-xs font-normal text-muted-foreground">{unit}</span>}
              </p>
              <Link className="text-xs text-primary underline underline-offset-4" to={`/progress?tab=trackers&tracker=${key}`}>Open tracker</Link>
            </div>
          ))}
        </div>
        {Object.values(summary).every(value => value === null) &&
          <p className="mt-4 text-sm text-muted-foreground">No entries for this day yet.</p>}
      </CardContent>
    </Card>
  );
}
