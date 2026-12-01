// The language of the pages: German or English, from the browser or the
// reader's choice, which is kept for the next visit.
import { de } from './de.ts';
import { en, type Words } from './en.ts';

export type Lang = 'de' | 'en';
export const LANGS: Record<Lang, Words> = { de, en };
const KEY = 'teasi-lang';

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'de' || saved === 'en') return saved;
  } catch {}
  return navigator.languages?.some((l) => l.toLowerCase().startsWith('de')) ? 'de' : 'en';
}

export let lang: Lang = initial();
export let t: Words = LANGS[lang];

export function setLang(l: Lang) {
  lang = l;
  t = LANGS[l];
  document.documentElement.lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {}
}
