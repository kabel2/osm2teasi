import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from '../scripts/countries.ts';
import { COUNTRIES, countryName, localName, same } from '../src/lib/countries.ts';

describe('countries', () => {
  it('src/data/countries.json is the table of rust/src/chart.rs (npm run countries)', () => {
    const rust = readFileSync(new URL('../../rust/src/chart.rs', import.meta.url), 'utf8');
    const strip = ({ region: _, ...c }: (typeof COUNTRIES)[number]) => c;
    expect(COUNTRIES.map(strip)).toEqual(parse(rust, {}));
    expect(COUNTRIES).toHaveLength(338);
  });

  it('names a prefix the way the device does', () => {
    const names: Record<string, string> = {
      Czech_Republic: 'Czech Republic',
      Alabama_USA: 'Alabama (United States)',
      Alberta_Canada: 'Alberta (Canada)',
      United_Kingdom: 'United Kingdom',
      Denmark: 'Denmark',
      'New_South_Wales_(Australia)': 'New South Wales (Australia)',
    };
    for (const [p, n] of Object.entries(names)) expect(countryName(p)).toBe(n);
  });

  it('takes the old prefixes for the same country, and nothing more', () => {
    for (const [a, b] of [
      ['CzechRepublic', 'Czech_Republic'],
      ['Alabama_UnitedStates', 'Alabama_USA'],
      ['GreatBritain', 'United_Kingdom'],
      ['PuertoRico', 'Puerto_Rico_USA'],
      ['NewSouthWales_(Australia)', 'New_South_Wales_(Australia)'],
    ])
      expect(same(a, b), `${a} ${b}`).toBe(true);
    expect(same('Georgia', 'Georgia_USA')).toBe(false);
    expect(same('Guinea', 'Guinea_Bissau')).toBe(false);
  });

  it('prefixes of the table are the same country only with the same name', () => {
    for (const p of COUNTRIES)
      for (const q of COUNTRIES)
        if (same(p.prefix, q.prefix))
          expect(countryName(q.prefix).toLowerCase(), `${p.prefix} ${q.prefix}`).toBe(
            countryName(p.prefix).toLowerCase(),
          );
  });

  it('names countries in the reader language', () => {
    expect(localName('Czech Republic', 'de')).toBe('Tschechien');
    expect(localName('Czech_Republic', 'de')).toBe('Tschechien');
    expect(localName('CzechRepublic', 'en')).toBe('Czechia');
    expect(localName('Alabama (United States)', 'de')).toBe('Alabama (Vereinigte Staaten)');
    expect(localName('Québec (Canada)', 'de')).toBe('Québec (Kanada)');
    expect(localName('West Bank', 'de')).toBe('West Bank');
    expect(localName('Nowhere_Land', 'de')).toBe('Nowhere Land');
  });
});
