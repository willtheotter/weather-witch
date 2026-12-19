// "Install Weather Witch": a small card offered when the browser says the app
// can be installed (Chrome, Edge, Android; Safari has no such event). Shown
// once per visit at most, never again after "Not now" for 30 days or after
// installing. Plain DOM, loaded only when the browser fires its event.
// It waits for the reader's first tap, key or scroll: a card popping up
// before anyone has touched the page is pushy, and it would also count as
// the page's largest paint (LCP) on a slow phone.
const KEY = 'ww-install-dismissed';
const QUIET_DAYS = 30;

export function dismissedRecently(now = Date.now(), storage = globalThis.localStorage) {
  try {
    const at = Number(storage?.getItem(KEY) ?? 0);
    return now - at < QUIET_DAYS * 864e5;
  } catch {
    return false;
  }
}

// Styles live here, not in the site's CSS, so pages that never offer an install don't download them.
const CSS = `.install-card {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 1300;
  max-width: 340px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--night, #211d3d);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
  font-size: 0.95rem;
}
.install-card p {
  margin: 0 0 10px;
  line-height: 1.4;
}
.install-actions {
  display: flex;
  gap: 8px;
}
.install-actions button {
  min-height: 44px;
  padding: 0 16px;
  border-radius: 10px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.install-yes {
  background: #c4b5fd;
  color: #1e1240;
  border: 0;
}
.install-no {
  background: transparent;
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.4);
}
@media (max-width: 700px) {
  .install-card {
    left: 12px;
    right: 12px;
    bottom: calc(76px + env(safe-area-inset-bottom));
    max-width: none;
  }
}`;

const FIRST_INPUT = ['pointerdown', 'keydown', 'scroll'];

export function showInstallPrompt(event) {
  if (dismissedRecently() || document.querySelector('.install-card')) return;
  if (navigator.userActivation?.hasBeenActive) return showCard(event);
  const go = () => {
    for (const type of FIRST_INPUT) window.removeEventListener(type, go, true);
    showCard(event);
  };
  for (const type of FIRST_INPUT) window.addEventListener(type, go, { capture: true, passive: true });
}

function showCard(event) {
  if (dismissedRecently() || document.querySelector('.install-card')) return;
  if (!document.getElementById('install-card-css')) {
    const style = document.createElement('style');
    style.id = 'install-card-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const card = document.createElement('div');
  card.className = 'install-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Install Weather Witch');
  card.innerHTML = `
    <p><strong>Install Weather Witch</strong><br>Open it from your home screen, with the last forecast kept for offline use.</p>
    <div class="install-actions">
      <button type="button" class="install-yes">Install</button>
      <button type="button" class="install-no">Not now</button>
    </div>`;
  const close = () => card.remove();
  card.querySelector('.install-yes').addEventListener('click', async () => {
    close();
    event.prompt();
    const choice = await event.userChoice.catch(() => null);
    if (choice?.outcome !== 'accepted') localStorage.setItem(KEY, String(Date.now()));
  });
  card.querySelector('.install-no').addEventListener('click', () => {
    localStorage.setItem(KEY, String(Date.now()));
    close();
  });
  card.addEventListener('keydown', (e) => e.key === 'Escape' && close());
  document.body.appendChild(card);
}
