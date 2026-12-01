// BikeNav/packages.xml: what the device checks at startup and what the
// TAHUNA Tool compares the files in Map/Countries with (docs/CHART_FILES.md
// 5.4).  Packages hold releases, releases hold <content> blocks, one per
// country, and those the <file> entries:
//
//   <package> <type>Map</type> <release> <content> <description>Germany
//     <file> <url>content/1/9/Germany_osm.v20210916 <md5> <size> ...
import { CHART, countryName, same } from './countries.ts';
import { type Element, element, parse } from './xml.ts';

// A file written onto the device, as packages.xml lists it.
export interface Written {
  name: string;
  size: number;
  md5: string;
}
// by layer (osm, ta, ...)
export type Layers = Record<string, Written>;

export interface Patch {
  xml: string;
  changed: string[];
  removed: string[];
  added: string[];
}

// <content> ids from here on are ours, not GPS Tuner's; so is a Map package
// whose release has such an id
export const OWN_ID = 9000000;
// the device takes the file name from behind the url's last '/': without
// one it opens the folder itself and calls the maps not installed correctly
const DIR = 'content/';

const fileName = (url: string) => url.slice(url.lastIndexOf('/') + 1);
const folder = (url: string) => url.slice(0, url.lastIndexOf('/') + 1);
const id = (e: Element) => Number.parseInt(e.get('id'), 10);

// The layer of a file of this map, or null for any other file.
function layerOf(name: string, prefix: string): string | null {
  const m = CHART.exec(name);
  return m && same(m[1], prefix) ? m[2].toLowerCase() : null;
}

// The names of all files packages.xml lists.
export function listedFiles(xml: string): string[] {
  return parse(xml)
    .find('file')
    .map((f) => fileName(f.get('url')));
}

// Point the entries of this map at the new files, drop the ones without a
// new file.  Entries of other maps and of the software stay as they are.
// A country of the original maps keeps its <content> block when its files
// were removed; new files of that country go back into it, with the folder
// of the url taken from `orig` (packages.orig.xml) where it lists them.
// A country the device never had gets a <content> of its own.
export function patchPackages(xml: string, prefix: string, written: Layers, orig = ''): Patch {
  const doc = parse(xml);
  const changed: string[] = [];
  const removed: string[] = [];
  const added: string[] = [];

  // the folder of each layer's url, the original's first
  const folders = new Map<string, string>();
  for (const f of [...files(orig), ...doc.find('file')]) {
    const url = f.get('url');
    const l = layerOf(fileName(url), prefix);
    if (l && !folders.has(l)) folders.set(l, folder(url));
  }

  const seen = new Set<string>();
  for (const f of doc.find('file')) {
    const url = f.element('url');
    const name = fileName(url?.text ?? '');
    const l = url && layerOf(name, prefix);
    if (!l) continue;
    const w = written[l];
    if (!w) {
      removed.push(name);
      f.remove();
      continue;
    }
    changed.push(name);
    seen.add(l);
    url.text = folder(url.text) + w.name;
    set(f, 'md5', w.md5);
    set(f, 'size', String(w.size));
  }

  const missing = Object.keys(written)
    .filter((l) => !seen.has(l))
    .sort();
  if (missing.length) {
    const names = [prefix.replace(/_/g, ' '), countryName(prefix)].map((n) => n.toLowerCase());
    const home = doc
      .find('content')
      .find(
        (c) =>
          names.includes(c.get('description').trim().toLowerCase()) ||
          c.elements('file').some((f) => layerOf(fileName(f.get('url')), prefix)),
      );
    const anyFolder = folders.values().next().value;
    if (home) {
      for (const l of missing) {
        home.append(fileEntry(written[l], folders.get(l) ?? anyFolder ?? DIR, home), `${home.indent} `);
        added.push(written[l].name);
      }
    } else {
      // a device that never had maps (one set up from a Teasi One2 card,
      // say) has no Map package at all
      if (!doc.find('package').some((p) => p.get('type') === 'Map')) addMapPackage(doc);
      const pkg = doc.find('package').find((p) => p.get('type') === 'Map' && p.element('release'));
      const release = pkg?.element('release');
      if (release) {
        const first = release.elements('content')[0];
        const indent = first ? first.indent : `${release.indent} `;
        const ids = doc.find('content').map(id).filter(Number.isFinite);
        const block = content(
          Math.max(OWN_ID - 1, ...ids) + 1,
          prefix,
          first?.get('version') || release.get('version'),
          indent,
          release.nl,
        );
        release.append(block, indent);
        for (const l of missing) {
          block.append(fileEntry(written[l], DIR, block), `${indent} `);
          added.push(written[l].name);
        }
      }
    }
  }

  for (const c of doc.find('content')) {
    if (!(id(c) >= OWN_ID)) continue;
    // a <content> of our own goes when its last file goes; one that an older
    // installer named after the prefix gets the name
    if (!c.elements('file').length) c.remove();
    else if (c.elements('file').some((f) => layerOf(fileName(f.get('url')), prefix)))
      set(c, 'description', countryName(prefix));
  }
  // and a Map package of our own when its last <content> goes
  for (const p of doc.find('package')) {
    const r = p.element('release');
    if (r && id(r) >= OWN_ID && !r.elements('content').length) p.remove();
  }

  return { xml: doc.toString(), changed, removed, added };
}

function files(xml: string): Element[] {
  try {
    return parse(xml).find('file');
  } catch {
    return [];
  }
}

function set(e: Element, tag: string, text: string) {
  const t = e.element(tag);
  if (t) t.text = text;
}

// A <file> entry for a <content> block, indented one step deeper.
function fileEntry(w: Written, dir: string, parent: Element): Element {
  const i1 = `${parent.indent} `;
  const i2 = `${i1} `;
  const nl = parent.nl;
  return element(
    [
      '<file>',
      `${i2}<url>${dir}${w.name}</url>`,
      `${i2}<md5>${w.md5}</md5>`,
      `${i2}<size>${w.size}</size>`,
      `${i2}<destination_path>%drive_0%/Bikenav/Map/Countries</destination_path>`,
      `${i2}<offset>0</offset>`,
      `${i1}</file>`,
    ].join(nl),
  );
}

// A <content> block of our own, without files yet.
function content(n: number, prefix: string, version: string, indent: string, nl: string): Element {
  const i1 = `${indent} `;
  return element(
    [
      '<content>',
      `${i1}<id>${n}</id>`,
      `${i1}<description>${countryName(prefix)}</description>`,
      `${i1}<version>${version}</version>`,
      `${i1}<icon_url>content/icon/flag/${prefix}.png</icon_url>`,
      `${indent}</content>`,
    ].join(nl),
  );
}

// A Map package like GPS Tuner's, named and numbered after the Basemap
// package as on a Teasi PRO (Basemap Update 6, Map Update 7), behind the
// last package.  The id of its release marks it as ours.
function addMapPackage(doc: Element) {
  const pkgs = doc.find('package');
  // only in a packages.xml as GPS Tuner writes it
  const root = doc.element('root');
  if (!root) return;
  const base = pkgs.find((p) => p.get('type') === 'Basemap');
  const ids = pkgs.map(id);
  let n = base ? id(base) + 1 : Math.max(0, ...ids.filter(Number.isFinite)) + 1;
  while (ids.includes(n)) n++;
  const name = (base?.get('name') || 'Teasi Pro Basemap Update').replace(/Basemap/i, 'Map');
  const date = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const last = pkgs.at(-1);
  const i0 = last?.indent || ' ';
  const i1 = i0 + (i0 || ' ');
  const i2 = i1 + (i0 || ' ');
  const nl = root.nl;
  const pkg = element(
    [
      '<package>',
      `${i1}<id>${n}</id>`,
      `${i1}<name>${name}</name>`,
      `${i1}<description>${name} Package</description>`,
      `${i1}<type>Map</type>`,
      `${i1}<image_url></image_url>`,
      `${i1}<icon_url></icon_url>`,
      `${i1}<group>${base?.element('group') ? base.get('group') : 'EU_OSM_TA'}</group>`,
      `${i1}<release>`,
      `${i2}<id>${OWN_ID}</id>`,
      `${i2}<version>5130</version>`,
      `${i2}<date>${date}</date>`,
      `${i2}<note>Teasi Europe Map</note>`,
      `${i1}</release>`,
      `${i0}</package>`,
    ].join(nl),
  );
  if (last) last.after(pkg);
  else root.append(pkg, i0);
}
