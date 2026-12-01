// The installer against a Teasi in memory and a connection that keeps breaking.
import { beforeEach, describe, expect, it } from 'vitest';
import { PackageSum } from '../src/lib/checksum.ts';
import { CHART } from '../src/lib/countries.ts';
import {
  type Device,
  type Event,
  openDevice,
  register,
  removeFiles,
  removeMap,
  unlisted,
} from '../src/lib/device.ts';
import { finished, install } from '../src/lib/install.ts';
import { patchPackages, type Written } from '../src/lib/packages.ts';
import { centralDirectory } from '../src/lib/zip.ts';
import { type FakeDir, flaky, makeZip, teasi } from './fake.ts';

const prefix = 'Isle_Of_Man';
const layers = ['osm', 'osmarea', 'osmpoi', 'osmpoint', 'ta', 'terrain'];
const data = Object.fromEntries(
  layers.map((l, i) => [
    `${prefix}_${l}.v20261101`,
    Uint8Array.from({ length: 30000 + i * 7000 }, (_, j) => (j * (i + 3)) ^ (j >> 8)),
  ]),
);
const zip = makeZip([...Object.entries(data), ['README.txt', new TextEncoder().encode('test')]]);
const files = centralDirectory(zip.slice(-65536), zip.length);
const charts = files.filter((f) => CHART.test(f.name));
const quiet = { log: () => {}, onBytes: () => {}, wait: async () => {} };

// packages.xml as the tests write it
const entry = (dir: string, name: string) =>
  `    <file>\n     <url>${dir}${name}</url>\n     <md5>0</md5>\n     <size>1</size>\n` +
  '     <destination_path>%drive_0%/Bikenav/Map/Countries</destination_path>\n' +
  '     <offset>0</offset>\n    </file>\n';
const block = (id: number, name: string, body: string) =>
  `   <content>\n    <id>${id}</id>\n    <description>${name}</description>\n` +
  `    <version>5130</version>\n${body}   </content>\n`;
const original =
  '<root>\n <package>\n  <type>Map</type>\n  <release>\n' +
  block(
    1,
    prefix.replace(/_/g, ' '),
    entry('content/1/9/', `${prefix}_osm.v20210916`) + entry('content/1/9/', `${prefix}_osmpoint.v20210916`),
  ) +
  block(2, 'Other', entry('content/1/8/', 'Other_osm.v20200101')) +
  '  </release>\n </package>\n</root>\n';
// the entries of what install() wrote, in the order of their names
const entries = (dir: string, written: Record<string, Written>) =>
  Object.values(written)
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((w) => entry(dir, w.name).replace('<md5>0', `<md5>${w.md5}`).replace('<size>1', `<size>${w.size}`))
    .join('');

// a Teasi with an old map of the same country and one of another
let bn: FakeDir;
let c: FakeDir;
let dev: Device;
beforeEach(async () => {
  const t = teasi();
  bn = t.bn;
  c = t.c;
  bn.set(
    'packages.xml',
    `<x>\n <file>\n  <url>content/1/${prefix}_ta.v20200101</url>\n  <md5>0</md5>\n  <size>0</size>\n </file>\n</x>\n`,
  );
  c.set(`${prefix}_ta.v20200101`, new Uint8Array(5));
  c.set('Other_osm.v20200101', new Uint8Array(7));
  dev = await openDevice(t.root);
});

// every file as in the zip, nothing left over, the other map still there
function expectInstalled() {
  for (const [name, d] of Object.entries(data)) expect(c.files.get(name), name).toEqual(d);
  expect(
    [...c.files.keys()].filter((n) => n.endsWith('.crswap') || n.startsWith(`${prefix}_ta.v2020`)),
  ).toEqual([]);
  expect(c.files.has('Other_osm.v20200101')).toBe(true);
}

describe('install', () => {
  it('goes on when the connection breaks every 20 KB', async () => {
    const counter = { requests: 0 };
    await install(dev, flaky(zip, 20000, counter), files, prefix, quiet);
    expectInstalled();
    expect(counter.requests).toBeGreaterThan(charts.length * 2);
    expect(bn.text('packages.xml')).toContain(`${prefix}_ta.v20261101</url>`);
  });

  it('goes on after the drive failed, with what it remembered', async () => {
    let memo: Record<string, Written> = {};
    let writes = 0;
    c.failWrite = () => ++writes === 3;
    await expect(
      install(dev, flaky(zip), files, prefix, { ...quiet, save: (m) => (memo = m) }),
    ).rejects.toThrow('the drive is gone');
    expect(Object.keys(memo).length).toBeGreaterThan(0);
    c.failWrite = null;
    let skipped = 0;
    await install(dev, flaky(zip), files, prefix, {
      ...quiet,
      done: memo,
      onBytes: (n, s) => {
        if (s) skipped += n;
      },
    });
    expect(skipped).toBeGreaterThan(0);
    expectInstalled();

    // remembered as done, but the file on the drive is short: written again
    const k = Object.keys(memo)[0];
    c.set(k, new Uint8Array(3));
    expect((await finished(dev, charts, memo))[k]).toBeUndefined();
  });

  it('says what it did', async () => {
    const events: Event[] = [];
    await install(dev, flaky(zip), files, prefix, { ...quiet, log: (e) => events.push(e) });
    expect(events).toEqual([
      { what: 'kept' },
      { what: 'deleted', name: `${prefix}_ta.v20200101` },
      ...charts.map((f) => ({ what: 'wrote', name: f.name })),
      { what: 'packages', changed: 1, added: 0, removed: 0 },
    ]);
  });

  it('stops when the zip changed on the server', async () => {
    const { FetchError } = await import('../src/lib/zip.ts');
    const stale = async () => {
      throw new FetchError('changed', false, true);
    };
    await expect(install(dev, stale, files, prefix, quiet)).rejects.toMatchObject({ stale: true });
  });

  it('refuses files of another map', async () => {
    await expect(install(dev, flaky(zip), files, 'Other', quiet)).rejects.toThrow('does not belong to Other');
  });
});

describe('packages.xml on the device', () => {
  it('Remove keeps the original, Install puts the entries back with the original folder', async () => {
    bn.set('packages.xml', original);
    c.set(`${prefix}_osm.v20210916`, new Uint8Array(5));
    await removeMap(dev, prefix, () => {});
    const removed = bn.text('packages.xml');
    expect(bn.text('packages.orig.xml')).toBe(original);
    expect(removed).not.toContain(`${prefix}_`);
    expect(removed).toContain('Other_osm');
    expect(c.files.has(`${prefix}_osm.v20210916`)).toBe(false);

    const written = await install(dev, flaky(zip), files, prefix, quiet);
    expect(bn.text('packages.xml')).toBe(
      original.replace(
        /(<description>[^<]*<\/description>\n[^\n]*\n)[\s\S]*?( {3}<\/content>)/,
        `$1${entries('content/1/9/', written)}$2`,
      ),
    );
  });

  it.each([
    ['packages.orig.xml made after the Remove', true],
    ['no packages.orig.xml', false],
  ])('without the original folder (%s): the url gets content/', async (_, withOrig) => {
    bn.set('packages.xml', original);
    await removeMap(dev, prefix, () => {});
    const removed = bn.text('packages.xml');
    if (withOrig) bn.set('packages.orig.xml', removed);
    else bn.files.delete('packages.orig.xml');
    await install(dev, flaky(zip), files, prefix, quiet);
    const x = bn.text('packages.xml');
    expect(x.split('<file>').length - 1).toBe(charts.length + 1);
    expect(x).toContain(`<url>content/${charts[0].name}</url>`);
  });

  it('a map the device never had gets a <content> of its own, Remove takes it out', async () => {
    const none = patchPackages(original, prefix, {}).xml.replace(
      /<description>[^<]*<\/description>/,
      '<description>Elsewhere</description>',
    );
    bn.set('packages.xml', none);
    const written = await install(dev, flaky(zip), files, prefix, quiet);
    const own =
      `   <content>\n    <id>9000000</id>\n    <description>${prefix.replace(/_/g, ' ')}</description>\n` +
      `    <version>5130</version>\n    <icon_url>content/icon/flag/${prefix}.png</icon_url>\n` +
      `${entries('content/', written)}   </content>\n`;
    expect(bn.text('packages.xml')).toBe(none.replace('  </release>', `${own}  </release>`));
    await removeMap(dev, prefix, () => {});
    expect(bn.text('packages.xml')).toBe(none);
  });

  it('a packages.xml without a Map package (a Teasi One2 card in a PRO) gets one, Remove takes it out', async () => {
    const pkg = (id: number, name: string, type: string) =>
      ` <package>\n  <id>${id}</id>\n  <name>${name}</name>\n  <type>${type}</type>\n  <group>EU_OSM_TA</group>\n` +
      `  <release>\n   <id>9${id}</id>\n   <version>5010</version>\n  </release>\n </package>\n`;
    const one2 =
      '<root>\n' +
      pkg(12, 'Teasi One2 Software Update', 'Software') +
      pkg(13, 'Teasi One2 Basemap Update', 'Basemap') +
      '</root>\n';
    bn.set('packages.xml', one2);
    const written = await install(dev, flaky(zip), files, prefix, quiet);
    const x = bn.text('packages.xml').replace(/<date>[^<]*</, '<date><');
    expect(x).toBe(
      one2.replace(
        '</root>',
        ' <package>\n  <id>14</id>\n  <name>Teasi One2 Map Update</name>\n' +
          '  <description>Teasi One2 Map Update Package</description>\n  <type>Map</type>\n' +
          '  <image_url></image_url>\n  <icon_url></icon_url>\n  <group>EU_OSM_TA</group>\n' +
          '  <release>\n   <id>9000000</id>\n   <version>5130</version>\n   <date></date>\n' +
          '   <note>Teasi Europe Map</note>\n   <content>\n    <id>9000000</id>\n' +
          `    <description>Isle Of Man</description>\n    <version>5130</version>\n` +
          `    <icon_url>content/icon/flag/${prefix}.png</icon_url>\n${entries('content/', written)}` +
          '   </content>\n  </release>\n </package>\n</root>',
      ),
    );
    await removeMap(dev, prefix, () => {});
    expect(bn.text('packages.xml')).toBe(one2);
  });

  it('unlisted files: a complete map goes in, an unfinished one and a stray file go', async () => {
    bn.set('packages.xml', original);
    const third = Uint8Array.from({ length: 3000 }, (_, i) => i * 7);
    c.set('Third_osm.v20261008', third);
    c.set(`${prefix}_osm.v20261008`, new Uint8Array(0));
    c.set('notes.txt', new Uint8Array(2));
    const odd = await unlisted(dev);
    expect(odd).toEqual({
      '': { files: ['notes.txt'], broken: ['notes.txt'] },
      [prefix]: {
        files: [`${prefix}_ta.v20200101`, `${prefix}_osm.v20261008`],
        broken: [`${prefix}_osm.v20261008`],
      },
      Third: { files: ['Third_osm.v20261008'], broken: [] },
    });
    await register(dev, 'Third', () => {});
    const sum = new PackageSum();
    sum.add(third);
    const x = bn.text('packages.xml');
    expect(x).toContain('<description>Third</description>');
    expect(x).toContain(
      `<url>content/Third_osm.v20261008</url>\n     <md5>${sum.md5()}</md5>\n     <size>3000</size>`,
    );
    await removeMap(dev, prefix, () => {});
    await removeFiles(dev, odd[''].files, () => {});
    expect(await unlisted(dev)).toEqual({});
  });
});
