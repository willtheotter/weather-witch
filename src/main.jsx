import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import './scene.css';
import App from './App.jsx';
import { BACKEND, DATA_MODE } from './config.js';
import { loadLanguage } from './i18n/i18n.js';

// /compare is its own small page, loaded only there.
const page = window.location.pathname.replace(/\/+$/, '') === '/compare' ? import('./compare/ComparePage.jsx').then((m) => m.default) : Promise.resolve(App);

const render = () =>
  page.then((Page) =>
    ReactDOM.createRoot(document.getElementById('root')).render(
      <React.StrictMode>
        <Page />
      </React.StrictMode>
    )
  );

// Mock and record modes swap in their fetch before the first request goes out.
// Spanish loads its dictionary first; English needs none.
const ready = Promise.all([
  DATA_MODE === 'live'
    ? null
    : import('./mock/install.js').then(({ installMockFetch, showMockBadge }) => {
        installMockFetch(DATA_MODE);
        showMockBadge(DATA_MODE);
      }),
  loadLanguage(),
]);
ready.then(render);

// The install card loads only when the browser offers to install the app.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  import('./pwa/installPrompt.js').then(({ showInstallPrompt }) => showInstallPrompt(event));
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}

// Dev only: warn when the Worker's Open-Meteo counter passes 80% for the day.
if (import.meta.env.DEV) ready.then(() => import('./dev/budgetBanner.js')).then(({ showBudgetBanner }) => showBudgetBanner(BACKEND));
