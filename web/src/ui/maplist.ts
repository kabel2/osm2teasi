// The maps on the server (maps/report.tsv), grouped by continent and
// filtered by what the reader types.
import { html, nothing, type TemplateResult } from 'lit-html';
import { lang, t } from '../i18n/index.ts';
import { localName } from '../lib/countries.ts';
import { size, update } from './page.ts';

export interface MapRow {
  continent: string;
  region: string; // Geofabrik's path, e.g. europe/czech-republic
  country: string; // as the firmware names it
  part: string; // the region of a country that comes in parts, else ''
  bytes: number;
  url: string;
}

let rows: MapRow[] | null = null;
let failed = false;
let filter = '';

const capital = (s: string) => s.replace(/\b./g, (c) => c.toUpperCase());

export function parseReport(tsv: string): MapRow[] {
  const seen = new Map<string, MapRow>();
  for (const line of tsv.split('\n').slice(1)) {
    const [region, country, status, , bytes] = line.split('\t');
    if (status !== 'ok') continue;
    const parts = region.split('/');
    const continent = parts[0];
    const name = parts[parts.length - 1];
    const pretty = name.replace(/-/g, ' ');
    seen.set(region, {
      continent,
      region,
      country,
      part: pretty.toLowerCase() === country.toLowerCase() ? '' : pretty,
      bytes: +bytes,
      url: `/maps/${capital(continent)}/${name}.zip`,
    });
  }
  return [...seen.values()];
}

export function loadMaps() {
  fetch('/maps/report.tsv', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.text() : ''))
    .then((text) => {
      rows = parseReport(text);
    })
    .catch(() => {
      failed = true;
    })
    .finally(() => update());
}

// The list, with `action` at the end of each row; with `scroll` it scrolls
// below the filter box instead of making the page long.
export function mapList(action: (r: MapRow) => TemplateResult | typeof nothing, scroll = false) {
  const filterBox = html`<input type="search" .value=${filter} placeholder=${t.filter} autocomplete="off"
    @input=${(e: Event) => {
      filter = (e.target as HTMLInputElement).value;
      update();
    }}>`;
  if (failed) return html`${filterBox}<p class="mute">${t.listFailed} <a href="/maps/">${t.allFiles}</a></p>`;
  if (!rows) return html`${filterBox}<p class="mute">${t.loading}</p>`;
  const q = filter.trim().toLowerCase();
  const named = rows.map((r) => ({ ...r, name: localName(r.country, lang) }));
  const by = new Map<string, typeof named>();
  for (const r of named)
    if (!q || `${r.name} ${r.country} ${r.region}`.toLowerCase().includes(q))
      by.set(r.continent, [...(by.get(r.continent) ?? []), r]);
  const continent = (c: string) => t.continents[c] ?? capital(c.replace(/-/g, ' '));
  const groups = [...by].sort(([a], [b]) => continent(a).localeCompare(continent(b), lang));
  return html`${filterBox}
    <div class=${scroll ? 'scroll' : ''}>
      ${
        groups.length
          ? groups.map(
              ([c, list]) => html`<h2>${continent(c)}</h2>
                <table>
                  ${list
                    .sort((a, b) => a.name.localeCompare(b.name, lang) || a.part.localeCompare(b.part))
                    .map(
                      (r) => html`<tr>
                        <td>${r.name} ${r.part ? html`<span class="part">${capital(r.part)}</span>` : nothing}</td>
                        <td class="n">${size(r.bytes)}</td>
                        <td class="b">${action(r)}</td>
                      </tr>`,
                    )}
                </table>`,
            )
          : html`<p class="mute">${rows.length ? t.nothingMatches : t.noMaps}</p>`
      }
    </div>`;
}
