import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import './scene.css';
import App from './App.jsx';
import { BACKEND, DATA_MODE } from './config.js';

const render = () =>
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );

// Mock and record modes swap in their fetch before the first request goes out.
const ready =
  DATA_MODE === 'live'
    ? Promise.resolve()
    : import('./mock/install.js').then(({ installMockFetch, showMockBadge }) => {
        installMockFetch(DATA_MODE);
        showMockBadge(DATA_MODE);
      });
ready.then(render);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}

// Dev only: warn when the Worker's Open-Meteo counter passes 80% for the day.
if (import.meta.env.DEV) ready.then(() => import('./dev/budgetBanner.js')).then(({ showBudgetBanner }) => showBudgetBanner(BACKEND));
