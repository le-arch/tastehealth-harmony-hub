import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { type BackupGroup, DEFAULT_GROUPS, GROUP_LABELS } from '../record-transfer/backup';
import { type Decision, comparePackage, reviewSignature } from '../offline-sync/engine';
import type { CloudState } from './store';
import { cloudSync } from './service';

export default function CloudSyncCard() {
  const [state, setState] = useState<CloudState | null>(null);
  const [groups, setGroups] = useState<BackupGroup[]>(DEFAULT_GROUPS);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  useEffect(() => {
    const refresh = () => { void cloudSync.review().then(setState).catch(() => setMessage('Local sync storage is unavailable.')); };
    const status = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setMessage(detail);
    };
    refresh();
    window.addEventListener('tastehealth:cloud-changed', refresh);
    window.addEventListener('tastehealth:records-changed', refresh);
    window.addEventListener('tastehealth:cloud-status', status);
    return () => {
      window.removeEventListener('tastehealth:cloud-changed', refresh);
      window.removeEventListener('tastehealth:records-changed', refresh);
      window.removeEventListener('tastehealth:cloud-status', status);
    };
  }, []);
  const comparisons = state?.inbox ? comparePackage(state.sync, state.inbox.incoming) : [];
  const conflicts = comparisons.filter(c => c.status === 'conflict');
  const signature = state?.inbox ? reviewSignature(state.sync, state.inbox.incoming) : '';
  useEffect(() => { setDecisions({}); }, [signature]);
  const run = async (task: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await task(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Cloud sync is unavailable.'); }
    finally { setBusy(false); }
  };
  return <Card>
    <CardHeader><CardTitle>Cloud synchronization</CardTitle>
      <CardDescription>Connect selected records to the configured TasteHealth cloud service.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {!state ? <>
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
          await cloudSync.check(); setMessage('Cloud connection is available.');
        })}>Check cloud connection</Button>
        <div className="space-y-2">{(Object.keys(GROUP_LABELS) as BackupGroup[]).map(group =>
          <div key={group} className="flex items-center gap-2">
            <Checkbox id={'cloud-' + group} checked={groups.includes(group)} onCheckedChange={checked =>
              setGroups(old => checked ? [...old, group] : old.filter(g => g !== group))} />
            <Label htmlFor={'cloud-' + group}>{GROUP_LABELS[group]}</Label>
          </div>)}</div>
        <div className="flex items-start gap-2">
          <Checkbox id="cloud-consent" checked={consent} onCheckedChange={v => setConsent(v === true)} />
          <Label htmlFor="cloud-consent">Allow the selected records to be uploaded to the connected cloud account.</Label>
        </div>
        <Button disabled={busy || !consent || !groups.length} onClick={() => void run(async () => {
          const next = await cloudSync.enable(groups); setState(next); setConsent(false);
          setMessage('Cloud synchronization enabled.');
          setState(await cloudSync.exchange());
        })}>Enable cloud sync</Button>
      </> : <>
        <p className="text-sm">Tracking {state.sync.groups.map(g => GROUP_LABELS[g]).join(', ')}.</p>
        <p className="text-sm">{Object.keys(state.sync.pending).length} changes pending</p>
        <p className="text-xs text-muted-foreground">Last exchange · {state.lastExchange ? new Date(state.lastExchange).toLocaleString() : 'Not yet exchanged'}</p>
        <Button disabled={busy || !!state.inbox} onClick={() => void run(async () => {
          setState(await cloudSync.exchange()); setMessage('Cloud exchange finished.');
        })}>Sync now</Button>
        {state.inbox && <div className="space-y-3 rounded-lg border p-3">
          <p className="font-medium">Cloud updates ready</p>
          <p className="text-sm">{comparisons.filter(c => c.status === 'apply').length} updates · {conflicts.length} conflicts</p>
          <details className="text-sm"><summary className="cursor-pointer">Review updates and deletions</summary>
            {comparisons.filter(c => c.status === 'apply').map(({ change }) => <p key={change.id} className="border-t py-1">
              {change.key.replace(/^th_/, '').replace(/_/g, ' ')} · {change.value === null ? 'Delete' : change.before === null ? 'Add' : 'Update'}
            </p>)}
          </details>
          {conflicts.map(({ change, local }) => <div key={change.id} className="space-y-1 border-t pt-2 text-sm">
            <p className="font-medium">{change.key.replace(/^th_/, '').replace(/_/g, ' ')}</p>
            <p>Local · {describe(local)}</p><p>Cloud · {describe(change.value)}</p>
            <select aria-label="Choose record version" className="rounded border bg-background p-2" value={decisions[change.id] || ''}
              onChange={e => setDecisions(old => ({ ...old, [change.id]: e.target.value as Decision }))}>
              <option value="" disabled>Choose a version</option><option value="local">Keep local</option><option value="incoming">Use cloud</option>
            </select>
          </div>)}
          <Button disabled={busy || conflicts.some(c => !decisions[c.change.id])} onClick={() => void run(async () => {
            setState(await cloudSync.apply(decisions, signature));
            setMessage('Cloud updates applied. Reload the app to refresh all screens.');
          })}>Apply cloud updates</Button>
        </div>}
        <Button variant="outline" disabled={busy} onClick={() => {
          if (window.confirm('Disconnect cloud sync and discard the local cloud queue? Local health records will remain.')) {
            void run(async () => { await cloudSync.disconnect(); setState(null); setMessage('Cloud sync disconnected.'); });
          }
        }}>Disconnect cloud sync</Button>
      </>}
      <p className="text-xs text-muted-foreground">Cloud exchanges run while the app is open. Non-conflicting updates apply on the next launch or when you choose Apply. Conflicts require review.</p>
      {message && <p role="status" className="text-sm">{message}</p>}
      {message.includes('Reload the app') && <Button variant="outline" onClick={() => window.location.reload()}>Reload app</Button>}
    </CardContent>
  </Card>;
}
function describe(value: Record<string, unknown> | null) {
  if (!value) return 'Deleted or absent';
  return Object.entries(value).filter(([key]) => key !== 'id').slice(0, 12).map(([key, v]) => {
    const text = typeof v === 'string' ? v : JSON.stringify(v);
    return `${key}: ${text?.startsWith('data:') ? '[attached image]' : (text || '').slice(0, 180)}`;
  }).join(' · ') || 'Record details';
}
