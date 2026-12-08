import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import '@fontsource/bangers/latin-400.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Published builds only: keep a copy of the game on the device so it opens without a connection.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  // A copy was already in charge when this page opened, so a change of copy means an update arrived.
  const hadCopy = !!sw.controller;
  let reloading = false;
  const refresh = () => {
    if (reloading) return;
    // Only swap on the main menu: never in the middle of a match or while building a wrestler.
    if (document.querySelector('main.menu:not(.creator)')) {
      reloading = true;
      location.reload();
    } else {
      setTimeout(refresh, 2000);
    }
  };
  sw.addEventListener('controllerchange', () => {
    if (hadCopy) refresh();
  });
  window.addEventListener('load', () => {
    sw.register('sw.js')
      .then((reg) => {
        // Home-screen apps stay open for days: look for a new version each time the game comes back into view.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  });
}
