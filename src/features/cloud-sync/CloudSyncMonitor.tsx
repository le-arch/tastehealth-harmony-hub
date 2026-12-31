import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cloudSync } from './service';

export default function CloudSyncMonitor() {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    let active = true, running = false;
    const refresh = () => { void cloudSync.get().then(s => { if (active) setWaiting(Boolean(s?.inbox)); }).catch(() => {}); };
    const sync = async () => {
      if (running || document.hidden || !navigator.onLine) return;
      running = true;
      try {
        const state = await cloudSync.exchange();
        if (active) {
          setWaiting(Boolean(state?.inbox));
          window.dispatchEvent(new CustomEvent('tastehealth:cloud-status', { detail: '' }));
        }
      } catch (error) {
        if (active) window.dispatchEvent(new CustomEvent('tastehealth:cloud-status', {
          detail: error instanceof Error ? error.message : 'Cloud sync is unavailable.',
        }));
      } finally { running = false; }
    };
    refresh(); void sync();
    const onVisible = () => { if (!document.hidden) void sync(); };
    const timer = window.setInterval(() => void sync(), 60_000);
    window.addEventListener('online', sync);
    window.addEventListener('tastehealth:cloud-changed', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false; window.clearInterval(timer);
      window.removeEventListener('online', sync);
      window.removeEventListener('tastehealth:cloud-changed', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return waiting ? <div className="border-b bg-muted px-4 py-2 text-center text-sm">
    Cloud updates are waiting for review. <Link to="/settings" className="text-primary underline">Open sync settings</Link>
  </div> : null;
}
