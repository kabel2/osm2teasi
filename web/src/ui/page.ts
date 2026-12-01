// What both pages share: rendering, the language switch, sizes and times.
import { html, render, type TemplateResult } from 'lit-html';
import { LANGS, type Lang, lang, setLang, t } from '../i18n/index.ts';
import './style.css';

let view: () => TemplateResult = () => html``;
let title: () => string = () => document.title;
let queued = false;
const after: (() => void)[] = [];

// Show the page; update() draws it again after a change of state.
export function mount(v: () => TemplateResult, pageTitle: () => string) {
  view = v;
  title = pageTitle;
  setLang(lang);
  draw();
}

export function update(then?: () => void) {
  if (then) after.push(then);
  if (queued) return;
  queued = true;
  queueMicrotask(draw);
}

function draw() {
  queued = false;
  document.title = title();
  render(view(), document.getElementById('root') as HTMLElement);
  for (const f of after.splice(0)) f();
}

export const langSwitch = () =>
  html`<nav class="lang">
    ${(Object.keys(LANGS) as Lang[]).map(
      (l) =>
        html`<button class=${l === lang ? 'on' : ''} lang=${l} @click=${() => {
          setLang(l);
          update();
        }}>${LANGS[l].langName}</button>`,
    )}
  </nav>`;

export function size(b: number): string {
  const digits = b >= 1e9 ? 2 : b < 10485760 ? 1 : 0;
  const n = new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return b >= 1e9 ? `${n.format(b / 1073741824)} GB` : `${n.format(b / 1048576)} MB`;
}

export const duration = (s: number) => (s > 90 ? t.minutes(Math.round(s / 60)) : t.seconds(Math.round(s)));
