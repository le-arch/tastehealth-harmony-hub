import { useEffect } from 'react';
import { syncService } from './service';

/** Also observes legacy screens that write directly to localStorage. */
export default function SyncMonitor() {
  useEffect(() => {
    let timer: number | undefined;
    const scan = () => { void syncService.scan().catch(() => { /* Settings reports storage errors on demand. */ }); };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(scan, 750);
    };
    const interval = window.setInterval(() => { if (!document.hidden) schedule(); }, 15_000);
    window.addEventListener('tastehealth:records-changed', schedule);
    window.addEventListener('storage', schedule);
    window.addEventListener('focus', schedule);
    document.addEventListener('visibilitychange', schedule);
    schedule();
    return () => {
      window.clearTimeout(timer); window.clearInterval(interval);
      window.removeEventListener('tastehealth:records-changed', schedule);
      window.removeEventListener('storage', schedule);
      window.removeEventListener('focus', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, []);
  return null;
}
