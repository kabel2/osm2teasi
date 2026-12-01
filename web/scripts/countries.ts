// The firmware's country table (COUNTRIES in rust/src/chart.rs) as
// src/data/countries.json, with the ISO 3166-1 alpha-2 code that
// Intl.DisplayNames needs for the name in the reader's language.
//   npm run countries
// test/countries.test.ts fails when the two drift apart.
import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('.', import.meta.url);
const ISO = '/usr/share/iso-codes/json/iso_3166-1.json'; // Debian/Ubuntu: iso-codes
// codes of the firmware that iso-codes does not have, or has under another code
const EXTRA: Record<string, string> = { XKS: 'XK', CUR: 'CW' };

export interface Country {
  name: string; // as the firmware names it
  code: number; // the chart header's country code
  iso: string; // the firmware's code: alpha-3, or alpha-3 + '_' + subdivision
  prefix: string; // of the chart file names
  region?: string; // alpha-2 of the country (of the state's country for a state)
}

export function parse(rust: string, alpha2: Record<string, string>): Country[] {
  return [...rust.matchAll(/^ {4}\("([^"]*)", (\d+), "([^"]*)", "([^"]*)"\),$/gm)].map(
    ([, name, code, iso, prefix]) => {
      const region = alpha2[iso.split('_')[0]];
      return { name, code: +code, iso, prefix, ...(region && { region }) };
    },
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const alpha2: Record<string, string> = { ...EXTRA };
  for (const c of JSON.parse(readFileSync(ISO, 'utf8'))['3166-1']) alpha2[c.alpha_3] = c.alpha_2;
  const rust = readFileSync(new URL('../../rust/src/chart.rs', here), 'utf8');
  const rows = parse(rust, alpha2);
  writeFileSync(
    new URL('../src/data/countries.json', here),
    `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`,
  );
  console.log(rows.length, 'countries');
}
