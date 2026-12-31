import { useEffect, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  HEALTH_TYPES, type ConnectedType, type HealthSnapshot, isAndroidApp, healthAvailability,
  requestHealthAccess, importHealthData, getHealthSnapshot, clearHealthSnapshot, openHealthSettings,
} from './healthConnect';

const labels: Record<ConnectedType, string> = {
  steps: 'Steps', sleep: 'Sleep', heartRate: 'Heart rate', weight: 'Weight', workouts: 'Workouts',
};

export default function HealthConnectSettings() {
  const [selected, setSelected] = useState<ConnectedType[]>(['steps']);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [snapshot, setSnapshot] = useState<HealthSnapshot | null>(getHealthSnapshot);

  useEffect(() => {
    let active = true;
    healthAvailability().then(result => { if (active) setAvailable(result.available); })
      .catch(() => { if (active) setAvailable(false); });
    return () => { active = false; };
  }, []);

  const connect = async () => {
    setBusy(true);
    setMessage('');
    try {
      const auth = await requestHealthAccess(selected);
      const granted = selected.filter(type => auth.readAuthorized.includes(type));
      if (!granted.length) {
        setMessage('No access was granted. You can change permissions in Health Connect.');
        return;
      }
      const result = await importHealthData(granted);
      setSnapshot(result);
      setMessage(granted.length < selected.length
        ? 'Imported the permitted data types. Some permissions were declined.'
        : 'Health Connect data imported.');
    } catch {
      setMessage('Could not import health data. Check Health Connect and try again.');
    } finally { setBusy(false); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><HeartPulse className="h-5 w-5 text-primary" />Health Connect</CardTitle>
        <CardDescription>Choose which Android health records TasteHealth may read.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isAndroidApp() ? <p className="text-sm text-muted-foreground">Connect Health Connect from the TasteHealth Android app. Web users can continue using manual trackers.</p>
          : available === false ? <p className="text-sm text-muted-foreground">Health Connect is unavailable. On supported devices, install or update Health Connect and try again.</p>
          : available === null ? <p className="text-sm">Checking Health Connect…</p>
          : <>
            <div className="grid grid-cols-2 gap-3">
              {HEALTH_TYPES.map(type => <div key={type} className="flex items-center gap-2">
                <Checkbox id={'hc-' + type} checked={selected.includes(type)} disabled={busy}
                  onCheckedChange={checked => setSelected(current => checked
                    ? [...current, type] : current.filter(item => item !== type))} />
                <Label htmlFor={'hc-' + type}>{labels[type]}</Label>
              </div>)}
            </div>
            <p className="text-xs text-muted-foreground">Imports up to 14 days of selected records. Workouts and measurements stay separate from manual logs on this device.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={connect} disabled={busy || !selected.length}>{busy ? 'Importing…' : 'Allow access and import'}</Button>
              <Button variant="outline" onClick={() => openHealthSettings().catch(() => setMessage('Could not open Health Connect settings.'))}>Health Connect settings</Button>
            </div>
          </>}
        {message && <p role="status" className="text-sm">{message}</p>}
        {snapshot && <div className="space-y-2 border-t pt-3">
          <p className="text-sm text-muted-foreground">Last imported {new Date(snapshot.importedAt).toLocaleString()}</p>
          <Button variant="outline" disabled={busy} onClick={() => {
            clearHealthSnapshot(); setSnapshot(null); setMessage('Imported data removed from this device.');
          }}>Remove imported data</Button>
        </div>}
      </CardContent>
    </Card>
  );
}
