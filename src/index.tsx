import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { Capacitor } from '@capacitor/core'
import './index.css'
import { applyReadyCloudUpdates } from './features/cloud-sync/service'

const renderApp = () => createRoot(document.getElementById("root")!).render(<App />);
// Restore non-conflicting cloud updates before screens read local records.
void applyReadyCloudUpdates().catch(() => {}).finally(renderApp);

// Register only for production builds so development changes remain immediate.
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The web app remains usable when installation is unavailable.
    });
  });
}
