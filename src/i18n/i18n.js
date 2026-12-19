// Translations. The English text is the key, so English needs no dictionary
// and costs nothing on the first page; Spanish loads as its own chunk before
// the app draws. Language comes from ?lang=es, else the device's saved choice.
export const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
];
const STORE = 'ww-lang';
let dict = null;
let current = 'en';

/** The language a page load should use. */
export function chooseLanguage(search = '', stored = null) {
  const asked = new URLSearchParams(search).get('lang');
  if (LANGUAGES.some((l) => l.id === asked)) return asked;
  return LANGUAGES.some((l) => l.id === stored) ? stored : 'en';
}

export const language = () => current;

export function setDictionary(id, table) {
  current = id;
  dict = id === 'en' ? null : table;
  if (typeof document !== 'undefined') document.documentElement.lang = id;
}

/** Translate `en`, filling {name} slots from `vars`. Missing entries fall back to English. */
export function t(en, vars) {
  const text = (dict && dict[en]) || en;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : text;
}

/** Load the saved/linked language (call before the first render). */
export function loadLanguage() {
  let stored = null;
  try {
    stored = localStorage.getItem(STORE);
  } catch {
    // private mode: no saved choice
  }
  const id = chooseLanguage(window.location.search, stored);
  // A ?lang link counts as choosing it on this device.
  if (id !== stored && new URLSearchParams(window.location.search).has('lang')) {
    try {
      localStorage.setItem(STORE, id);
    } catch {
      // not saved; the link still carries it
    }
  }
  if (id === 'en') return Promise.resolve(setDictionary('en'));
  return import('./es.js').then((m) => setDictionary(id, m.default));
}

/** Switch language: saved on the device and in the address, then the page reloads in it. */
export function switchLanguage(id) {
  try {
    localStorage.setItem(STORE, id);
  } catch {
    // still applies through the address
  }
  const url = new URL(window.location.href);
  if (id === 'en') url.searchParams.delete('lang');
  else url.searchParams.set('lang', id);
  window.location.assign(url);
}
