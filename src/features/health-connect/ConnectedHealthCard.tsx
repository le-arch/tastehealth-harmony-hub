import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse, Footprints } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { localDay } from '@/features/daily-health/summary';
import { getHealthSnapshot, isAndroidApp } from './healthConnect';

export default function ConnectedHealthCard() {
  const [snapshot, setSnapshot] = useState(getHealthSnapshot);
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const update = () => { setSnapshot(getHealthSnapshot()); setToday(localDay(new Date())); };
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
  if (!snapshot && !isAndroidApp()) return null;
  const steps = snapshot?.steps?.[today];
  return <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2"><HeartPulse className="h-5 w-5 text-primary" />Connected health</CardTitle>
      <CardDescription>Health Connect records imported to this device.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-3">
      {steps !== undefined && <div className="flex items-center gap-2"><Footprints className="h-5 w-5 text-primary" /><span>Steps today</span><strong data-no-translate>{Math.round(steps).toLocaleString()}</strong></div>}
      {snapshot?.sleep && <p className="text-sm">Latest sleep <span data-no-translate>· {(snapshot.sleep.value / 60).toFixed(1)} h <ReadingDate date={snapshot.sleep.date} source={snapshot.sleep.source} /></span></p>}
      {snapshot?.heartRate && <p className="text-sm">Latest heart rate <span data-no-translate>· {Math.round(snapshot.heartRate.value)} bpm <ReadingDate date={snapshot.heartRate.date} source={snapshot.heartRate.source} /></span></p>}
      {snapshot?.weight && <p className="text-sm">Latest weight <span data-no-translate>· {snapshot.weight.value.toFixed(1)} kg <ReadingDate date={snapshot.weight.date} source={snapshot.weight.source} /></span></p>}
      {!snapshot && <p className="text-sm text-muted-foreground">Choose the records you want to import in Settings.</p>}
      <Link className="text-sm text-primary underline underline-offset-4" to="/settings">Manage Health Connect</Link>
    </CardContent>
  </Card>;
}

function ReadingDate({ date, source }: { date: string; source?: string }) {
  return <span className="text-xs text-muted-foreground"> · {new Date(date).toLocaleDateString()}{source ? ' · ' + source : ''}</span>;
}
