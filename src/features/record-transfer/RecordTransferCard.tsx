import { useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  type Backup, type BackupGroup, DEFAULT_GROUPS, GROUP_LABELS, MAX_BACKUP_BYTES,
  createBackup, parseBackup, previewMerge, applyMerge, groupForKey,
} from './backup';
import { exportFile } from './transferFile';

const groups = Object.keys(GROUP_LABELS) as BackupGroup[];

export default function RecordTransferCard() {
  const [selected, setSelected] = useState<BackupGroup[]>(DEFAULT_GROUPS);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [replaceSettings, setReplaceSettings] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => {
    if (!backup) return null;
    try { return previewMerge(localStorage, backup, replaceSettings); }
    catch { return null; }
  }, [backup, replaceSettings]);

  const exportRecords = async () => {
    setBusy(true); setMessage('');
    try {
      const data = createBackup(localStorage, selected);
      if (!Object.keys(data.records).length) { setMessage('No records found in the selected groups.'); return; }
      await exportFile(data);
      setMessage('Backup prepared. Keep the file somewhere private.');
    } catch (error) { setMessage(error instanceof Error && error.message === 'Backup exceeds 15 MB.'
      ? 'The backup exceeds 15 MB. Select fewer groups and try again.'
      : 'Could not prepare or share the backup. Please try again.'); }
    finally { setBusy(false); }
  };
  const readFile = async (file?: File) => {
    setBackup(null); setReplaceSettings(false); setMessage('');
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) { setMessage('This backup is larger than 15 MB.'); return; }
    setBusy(true);
    try {
      const data = parseBackup(await file.text());
      if (!Object.keys(data.records).length) throw new Error('Empty backup');
      setBackup(data);
    } catch { setMessage('This file is not a supported TasteHealth backup.'); }
    finally { setBusy(false); }
  };
  const importRecords = () => {
    if (!backup) return;
    try {
      applyMerge(localStorage, backup, replaceSettings);
      setBackup(null);
      window.location.reload();
    } catch { setMessage('Import failed. Check available device storage and try again.'); }
  };
  return <Card>
    <CardHeader>
      <CardTitle>Move records between devices</CardTitle>
      <CardDescription>Export a backup on one device and import it on another.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Backups can contain health details, journal entries and photos. Choose a private destination when saving or sharing.</p>
      <div className="space-y-2">
        {groups.map(group => <div key={group} className="flex items-center gap-2">
          <Checkbox id={'backup-' + group} checked={selected.includes(group)} onCheckedChange={checked =>
            setSelected(current => checked ? [...current, group] : current.filter(g => g !== group))} />
          <Label htmlFor={'backup-' + group}>{GROUP_LABELS[group]}</Label>
        </div>)}
      </div>
      <Button disabled={busy || !selected.length} onClick={exportRecords}>Export backup</Button>
      <div className="space-y-3 border-t pt-4">
        <Label htmlFor="backup-file">Import a backup file</Label>
        <input ref={fileRef} id="backup-file" type="file" accept=".json,application/json" disabled={busy}
          className="block max-w-full text-sm" onChange={e => {
            const file = e.target.files?.[0]; void readFile(file); e.target.value = '';
          }} />
        {backup && <div className="space-y-3 rounded-lg border p-3">
          <p className="text-sm">Backup created {new Date(backup.createdAt).toLocaleString()}</p>
          <ul className="text-sm text-muted-foreground">
            {groups.filter(group => Object.keys(backup.records).some(key => groupForKey(key) === group))
              .map(group => <li key={group}>{GROUP_LABELS[group]}</li>)}
          </ul>
          {preview ? <p className="text-sm">{preview.additions} new records, {preview.settings} settings to import, {preview.conflicts} existing differences kept, {preview.unchanged} unchanged.</p>
            : <p className="text-sm">Local records could not be compared. Import is unavailable.</p>}
          <div className="flex items-center gap-2">
            <Checkbox id="replace-settings" checked={replaceSettings} onCheckedChange={checked => setReplaceSettings(checked === true)} />
            <Label htmlFor="replace-settings">Replace existing settings and wearable summaries</Label>
          </div>
          <p className="text-xs text-muted-foreground">Records with matching IDs keep the local version. Replacing settings can change your profile, preferences and imported wearable data.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!preview || !Object.keys(preview.changes).length} onClick={importRecords}>Merge records and reload</Button>
            <Button variant="outline" onClick={() => setBackup(null)}>Cancel</Button>
          </div>
        </div>}
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
    </CardContent>
  </Card>;
}
