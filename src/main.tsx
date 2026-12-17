import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { readAppearanceSettings, applyAppearanceSettings } from './lib/themeService';
import { initAnalytics } from './lib/analyticsService';
import { initOfflineSyncManager } from './lib/offlineSyncService';
import { registerPWA } from './lib/pwa/pwaManager';

// Preserve a private invite across authentication without sending its fragment to analytics.
if (location.pathname === '/social' && /^#pass=[A-Za-z0-9]{20}\.[a-f0-9-]{36}$/.test(location.hash)) {
  try {
    sessionStorage.setItem('pendingClubInvite', JSON.stringify({code:location.hash.slice(6),time:Date.now()}));
    history.replaceState(history.state,'',location.pathname+location.search);
  } catch { /* The invite can still be pasted manually. */ }
}
applyAppearanceSettings(readAppearanceSettings());

// Initialize offline capabilities, background sync, and analytics
initOfflineSyncManager();
initAnalytics().catch(console.error);

// Safely register PWA Service Worker after window load so initial render remains instantaneous,
// and gracefully track update lifecycle events without interrupting active user workflows.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const registerServiceWorker = () => {
    registerPWA().catch((error) => {
      console.warn('[PWA] Service Worker registration notice:', error);
    });
  };

  if (document.readyState === 'complete') {
    registerServiceWorker();
  } else {
    window.addEventListener('load', registerServiceWorker, { once: true });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

