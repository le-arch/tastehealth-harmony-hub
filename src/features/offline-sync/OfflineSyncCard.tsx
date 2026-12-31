import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { type BackupGroup, DEFAULT_GROUPS, GROUP_LABELS, MAX_BACKUP_BYTES } from '../record-transfer/backup';
import { exportJsonFile } from '../record-transfer/transferFile';
import {
  type SyncState, type SyncPackage, type Decision, comparePackage, makeBatch, parsePackage, reviewSignature,
} from './engine';
import { syncService } from './service';

function describe(value: Record<string, unknown> | null) {
  if (!value) return 'Deleted or absent';
  return Object.entries(value).filter(([key]) => key !== 'id').slice(0, 12).map(([key, v]) => {
    const text = typeof v === 'string' ? v : JSON.stringify(v);
    const display = text?.startsWith('data:') ? '[attached image]' : (text ?? '').slice(0, 180);
    return `${key}: ${display}`;
  }).join(' · ') || 'Record details';
}
export default function OfflineSyncCard() {
  const [state, setState] = useState<SyncState | null>(null);
  const [groups, setGroups] = useState<BackupGroup[]>(DEFAULT_GROUPS);
  const [pkg, setPkg] = useState<SyncPackage | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () => { void syncService.get().then(setState).catch(() => setMessage('Local sync storage is unavailable.')); };
    void syncService.scan().then(setState).catch(() => setMessage('Local sync storage is unavailable.'));
    window.addEventListener('tastehealth:sync-changed', refresh);
    return () => window.removeEventListener('tastehealth:sync-changed', refresh);
  }, []);
  const comparisons = useMemo(() => state && pkg ? comparePackage(state, pkg) : [], [state, pkg]);
  const signature = state && pkg ? reviewSignature(state, pkg) : '';
  useEffect(() => { setDecisions({}); }, [signature]);
  const conflicts = comparisons.filter(c => c.status === 'conflict');
  const actionable = comparisons.filter(c => ['apply', 'same', 'conflict'].includes(c.status));
  const pending = state ? Object.keys(state.pending).length : 0;
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The operation could not be completed.');
    } finally { setBusy(false); }
  };
  const exportChanges = () => run(async () => {
    const fresh = await syncService.scan();
    if (!fresh) return;
    setState(fresh);
    const batch = makeBatch(fresh);
    if (!batch.changes.length) { setMessage('No changes to export.'); return; }
    await exportJsonFile(JSON.stringify(batch), `tastehealth-changes-${Date.now()}.json`);
    setState(await syncService.exported(batch.changes));
    setMessage('File prepared. Import it on the other device before marking it delivered.');
  });
  const readFile = (file?: File) => run(async () => {
    setPkg(null); setDecisions({});
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) throw new Error('This file exceeds 15 MB.');
    const parsed = parsePackage(await file.text());
    setState(await syncService.scan()); setPkg(parsed);
  });
  const importChanges = () => run(async () => {
    if (!pkg || !state) return;
    const next = await syncService.import(pkg, decisions, signature);
    setState(next); setPkg(null);
    setMessage('Changes imported. Reload the app to refresh all open screens.');
  });
  return <Card>
    <CardHeader><CardTitle>Offline change sync</CardTitle>
      <CardDescription>Track changes locally and exchange smaller files between devices.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Changes stay on this device until you export them. Files can contain sensitive health information. Cloud upload and automatic delivery are unavailable.</p>
      {!state ? <>
        <div className="space-y-2">{(Object.keys(GROUP_LABELS) as BackupGroup[]).map(group =>
          <div key={group} className="flex items-center gap-2">
            <Checkbox id={'sync-' + group} checked={groups.includes(group)} onCheckedChange={checked =>
              setGroups(old => checked ? [...old, group] : old.filter(g => g !== group))} />
            <Label htmlFor={'sync-' + group}>{GROUP_LABELS[group]}</Label>
          </div>)}</div>
        <Button disabled={busy || !groups.length} onClick={() => run(async () => {
          setState(await syncService.start(groups)); setMessage('Local change tracking enabled.');
        })}>Enable local tracking</Button>
      </> : <>
        <p className="text-sm">Tracking {state.groups.map(g => GROUP_LABELS[g]).join(', ')}.</p>
        <p className="text-sm font-medium">{pending} pending changes</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !pending} onClick={exportChanges}>Export next batch</Button>
          {!!state.exportedChanges?.length && <Button variant="outline" disabled={busy} onClick={() => run(async () => {
            setState(await syncService.acknowledge()); setMessage('Exported changes marked delivered.');
          })}>Mark last file delivered</Button>}
          <Button variant="outline" disabled={busy} onClick={() => run(async () => {
            setState(await syncService.queueAll()); setMessage('Current records queued for export.');
          })}>Queue all current records</Button>
        </div>
        <p className="text-xs text-muted-foreground">Mark a file delivered only after importing it on the other device. Changes made after export remain pending.</p>
        <div className="space-y-3 border-t pt-3">
          <Label htmlFor="sync-file">Import change file</Label>
          <input id="sync-file" type="file" accept=".json,application/json" disabled={busy} className="block max-w-full text-sm"
            onChange={e => { const file = e.target.files?.[0]; void readFile(file); e.target.value = ''; }} />
          {pkg && <div className="space-y-3 rounded-lg border p-3">
            <p className="text-sm">{comparisons.filter(c => c.status === 'apply').length} to apply · {conflicts.length} conflicts · {comparisons.filter(c => c.status === 'excluded').length} excluded</p>
            <details className="text-sm">
              <summary className="cursor-pointer">Review incoming changes and deletions</summary>
              <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                {comparisons.filter(c => c.status === 'apply').map(({ change }) => <div key={change.id} className="border-t pt-2">
                  <p className="font-medium">{change.key.replace(/^th_/, '').replace(/_/g, ' ')} · {change.value === null ? 'Delete' : change.before === null ? 'Add' : 'Update'}</p>
                  <p className="text-muted-foreground">{describe(change.value ?? change.before)}</p>
                </div>)}
              </div>
            </details>
            {conflicts.map(({ change, local }) => <div key={change.id} className="space-y-1 border-t pt-2 text-sm">
              <p className="font-medium">{change.key.replace(/^th_/, '').replace(/_/g, ' ')}</p>
              <p>Local · {describe(local)}</p><p>Incoming · {describe(change.value)}</p>
              <select aria-label="Resolve conflict" className="rounded border bg-background p-2" value={decisions[change.id] || ''}
                onChange={e => setDecisions(old => ({ ...old, [change.id]: e.target.value as Decision }))}>
                <option value="" disabled>Choose a version</option><option value="local">Keep local</option><option value="incoming">Use incoming</option>
              </select>
            </div>)}
            <div className="flex gap-2">
              <Button disabled={busy || !actionable.length || conflicts.some(c => !decisions[c.change.id])} onClick={importChanges}>Apply changes</Button>
              <Button variant="outline" onClick={() => setPkg(null)}>Cancel</Button>
            </div>
          </div>}
        </div>
        <Button variant="outline" disabled={busy} onClick={() => {
          if (!window.confirm('Stop tracking and discard the pending sync queue? Your health records will remain.')) return;
          void run(async () => { await syncService.stop(); setState(null); setPkg(null); setMessage('Local tracking stopped.'); });
        }}>Stop local tracking</Button>
      </>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {message.includes('Reload the app') && <Button variant="outline" onClick={() => window.location.reload()}>Reload app</Button>}
    </CardContent>
  </Card>;
}
