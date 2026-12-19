import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import es from './es.js';
import { ALL_TABS } from '../lib/tabs.js';
import { ACTIVITIES } from '../lib/planner.js';
import { chooseLanguage, language, setDictionary, t } from './i18n.js';

const files = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.jsx?$/.test(f) && !/\.test\./.test(f) && f !== 'es.js' ? [p] : [];
  });

describe('translations', () => {
  afterEach(() => setDictionary('en'));

  it('falls back to English and fills slots', () => {
    expect(t('Hello {name}', { name: 'Ada' })).toBe('Hello Ada');
    setDictionary('es', { 'Hello {name}': 'Hola {name}' });
    expect(language()).toBe('es');
    expect(t('Hello {name}', { name: 'Ada' })).toBe('Hola Ada');
    expect(t('Not translated')).toBe('Not translated');
  });

  it('picks the language from ?lang, then the saved choice', () => {
    expect(chooseLanguage('?lang=es', 'en')).toBe('es');
    expect(chooseLanguage('?lang=fr', 'es')).toBe('es');
    expect(chooseLanguage('', null)).toBe('en');
  });

  it('has Spanish for every literal t() key in the app', () => {
    const missing = [];
    for (const f of files('src')) {
      const src = readFileSync(f, 'utf8');
      if (!src.includes('i18n')) continue;
      for (const m of src.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1).)+?)\1/g)) if (!(m[2] in es)) missing.push(`${f}: ${m[2]}`);
    }
    expect(missing).toEqual([]);
  });

  it('has Spanish for page names, mottos and activities', () => {
    for (const tab of ALL_TABS) {
      expect(es[tab.label], tab.label).toBeTruthy();
      if (tab.motto) expect(es[tab.motto], tab.motto).toBeTruthy();
    }
    for (const a of ACTIVITIES) expect(es[a.label], a.label).toBeTruthy();
  });

  it('keeps every {slot} in each Spanish string', () => {
    for (const [en, text] of Object.entries(es)) {
      const slots = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(slots(text), en).toEqual(slots(en));
    }
  });
});
