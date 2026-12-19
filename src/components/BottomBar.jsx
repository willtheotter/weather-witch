// The phone navigation: Past / Now / Future and Maps at the thumb, with the
// other pages behind "More". Shown only on narrow screens (see pages.css).
import { useEffect, useRef, useState } from 'react';
import { MORE_TABS, TIME_TABS } from '../lib/tabs.js';
import { t } from '../i18n/i18n.js';

const MAIN = [...TIME_TABS, { id: 'maps', label: 'Maps', glyph: '◈' }];
const REST = MORE_TABS.filter((t) => t.id !== 'maps');

export default function BottomBar({ tab, onTab }) {
  const [open, setOpen] = useState(false);
  const moreRef = useRef(null);
  const inRest = REST.some((t) => t.id === tab);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !moreRef.current?.contains(e.target)) {
        setOpen(false);
        if (e.type === 'keydown') moreRef.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('pointerdown', close);
    };
  }, [open]);

  const go = (id) => {
    setOpen(false);
    onTab(id);
  };

  return (
    <nav className="bottom-bar" aria-label={t('Pages')}>
      <ul>
        {MAIN.map((tb) => (
          <li key={tb.id}>
            <button type="button" aria-current={tab === tb.id ? 'page' : undefined} onClick={() => go(tb.id)}>
              <span className="bottom-glyph" aria-hidden="true">
                {tb.glyph}
              </span>
              {t(tb.label)}
            </button>
          </li>
        ))}
        <li ref={moreRef} className="bottom-more">
          <button type="button" aria-expanded={open} aria-controls="bottom-more-list" aria-current={inRest ? 'page' : undefined} onClick={() => setOpen((o) => !o)}>
            <span className="bottom-glyph" aria-hidden="true">
              ⋯
            </span>
            {t('More')}
          </button>
          {open && (
            <ul id="bottom-more-list" className="bottom-menu">
              {REST.map((tb) => (
                <li key={tb.id}>
                  <button type="button" aria-current={tab === tb.id ? 'page' : undefined} onClick={() => go(tb.id)}>
                    {t(tb.label)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </li>
      </ul>
    </nav>
  );
}
