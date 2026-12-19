import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import './scene.css';
import App from './App.jsx';
import { DATA_MODE } from './config.js';

const render = () =>
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );

if (DATA_MODE === 'live') render();
else {
  // Mock and record modes swap in their fetch before the first request goes out.
  import('./mock/install.js').then(({ installMockFetch, showMockBadge }) => {
    installMockFetch(DATA_MODE);
    showMockBadge(DATA_MODE);
    render();
  });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}
