import { Capacitor } from '@capacitor/core';
import { MAX_BACKUP_BYTES, type Backup } from './backup';

export async function exportFile(backup: Backup) {
  const json = JSON.stringify(backup);
  return exportJsonFile(json, `tastehealth-${backup.createdAt.slice(0, 10)}.json`);
}
export async function exportJsonFile(json: string, name: string) {
  if (new Blob([json]).size > MAX_BACKUP_BYTES) throw new Error('Backup exceeds 15 MB.');
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'), import('@capacitor/share'),
    ]);
    const file = await Filesystem.writeFile({
      path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8,
    });
    await Share.share({ title: 'TasteHealth backup', files: [file.uri], dialogTitle: 'Save or share backup' });
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
