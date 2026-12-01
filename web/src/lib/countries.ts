// Map files, countries and their names.
import table from '../data/countries.json';

export interface Country {
  name: string;
  code: number;
  iso: string;
  prefix: string;
  region?: string;
}
export const COUNTRIES: Country[] = table;

// A chart file: prefix, layer, date.
export const CHART = /^(.+)_(osm|osmarea|osmpoi|osmpoint|ta|terrain)\.v(\d{8})$/i;

// The production batches (first 8 digits of the serial) that share the
// built-in key the maps are made for.
export const BATCHES = (
  '20130125 20130212 20130213 20130807 20131010 20131020 20131026 20150215 20160505 ' +
  '20160509 20161014 20161028 20170606 20170707 20180914 20181225 20190320 20190415 20190618'
).split(' ');

// The map list on the device shows a map under the translation of "country" +
// "_<part>" for every '_'-separated part of the file prefix, in lower case,
// with usa and canada as "_(united_states)" and "_(canada)": Czech_Republic is
// country_czech_republic.  Older zips were named CzechRepublic, which shows up
// as "#country_czechrepublic"; same() still takes them for the same country,
// so installing the map again replaces them.
export const countryName = (prefix: string) =>
  prefix
    .replace(/_USA$/, ' (United States)')
    .replace(/_Canada$/, ' (Canada)')
    .replace(/_/g, ' ');

// the old prefixes that differ by more than '_' and UnitedStates -> USA
const OLD: Record<string, string> = {
  greatbritain: 'unitedkingdom',
  micronesiafederatedstatesof: 'micronesia',
  virginislandsus: 'virginislandsusa',
  americansamoa: 'americansamoausa',
  guam: 'guamusa',
  marshallislands: 'marshallislandsusa',
  northernmarianaislands: 'northernmarianaislandsusa',
  palau: 'palauusa',
  puertorico: 'puertoricousa',
};
const key = (p: string) => {
  const n = p
    .toLowerCase()
    .replace(/[_\s(),.'-]/g, '')
    .replace(/unitedstates/g, 'usa');
  return OLD[n] ?? n;
};
export const same = (a: string, b: string) => key(a) === key(b);

// The name of a country of the table (by its firmware name, or by a file
// prefix) in the reader's language: "Tschechien", "Alabama (Vereinigte
// Staaten)".  What Intl does not know stays as the firmware has it.
export function localName(nameOrPrefix: string, lang: string): string {
  const c =
    COUNTRIES.find((c) => c.name === nameOrPrefix) ?? COUNTRIES.find((c) => same(c.prefix, nameOrPrefix));
  if (!c) return countryName(nameOrPrefix);
  const of = c.region && regionName(c.region, lang);
  if (!of) return c.name;
  // a state, province or island of a country: "Alabama (United States)"
  return c.iso.includes('_') && / \(/.test(c.name) ? `${c.name.replace(/ \(.*$/, '')} (${of})` : of;
}

const names = new Map<string, Intl.DisplayNames>();
function regionName(region: string, lang: string) {
  try {
    if (!names.has(lang))
      names.set(lang, new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }));
    return names.get(lang)?.of(region);
  } catch {
    return undefined;
  }
}
