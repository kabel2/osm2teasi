// The installer against an in-memory Teasi and a connection that keeps
// breaking:  node test.js <a map zip from build_world.sh>
'use strict';
const fs = require('fs'), {execFileSync} = require('child_process');
const F = require('./html/install/flash.js');

// just enough of the File System Access API; like Chrome, a file is written
// into a .crswap and gets its name on close
class FileH {
  constructor(dir, name) { this.kind = 'file'; this.dir = dir; this.name = name; }
  async getFile() {
    const d = this.dir.files.get(this.name);
    return {size: d.length, text: async () => Buffer.from(d).toString(), slice: (a, b) => new Blob([d.subarray(a, b)]),
            arrayBuffer: async () => d.buffer.slice(d.byteOffset, d.byteOffset + d.length)};
  }
  async createWritable() {
    const dir = this.dir, name = this.name, swap = name + '.crswap', parts = [];
    dir.files.set(swap, new Uint8Array(0));
    return {
      write: async x => {
        if (dir.failWrite?.()) throw new DOMException('the drive is gone', 'NotFoundError');
        parts.push(Buffer.from(x));
        dir.files.set(swap, Buffer.concat(parts));
      },
      close: async () => { dir.files.delete(swap); dir.files.set(name, new Uint8Array(Buffer.concat(parts))); },
      abort: async () => { dir.files.delete(swap); },
    };
  }
}
class DirH {
  constructor(name) { this.kind = 'directory'; this.name = name; this.files = new Map(); this.dirs = new Map(); }
  async *entries() {
    yield* this.dirs;
    for (const n of [...this.files.keys()]) yield [n, new FileH(this, n)];
  }
  async getFileHandle(n, o) {
    if (!this.files.has(n)) {
      if (!o?.create) throw new DOMException(n, 'NotFoundError');
      this.files.set(n, new Uint8Array(0));
    }
    return new FileH(this, n);
  }
  async removeEntry(n) { this.files.delete(n); }
}

const path = process.argv[2];
const zip = new Uint8Array(fs.readFileSync(path));
const files = F.centralDirectory(zip.slice(-65536), zip.length);
const charts = files.filter(f => F.CHART.test(f.name));
const prefix = F.CHART.exec(charts[0].name)[1];
const quiet = {log: () => {}, onBytes: () => {}, wait: async () => {}};

// a Teasi with an old map of the same country and one of another
async function device() {
  const root = new DirH('TEASI'), bn = new DirH('BikeNav'), map = new DirH('Map'), c = new DirH('Countries');
  root.dirs.set('BikeNav', bn); bn.dirs.set('Map', map); map.dirs.set('Countries', c);
  bn.files.set('packages.xml', Buffer.from('<x>\n <file>\n  <url>content/1/' + prefix +
               '_ta.v20200101</url>\n  <md5>0</md5>\n  <size>0</size>\n </file>\n</x>\n'));
  c.files.set(prefix + '_ta.v20200101', new Uint8Array(5));
  c.files.set('Other_osm.v20200101', new Uint8Array(7));
  return {c, bn, dev: await F.openDevice(root)};
}

// a server that drops the connection every `every` bytes
let requests = 0;
const flaky = every => async (pos, end) => {
  requests++;
  let sent = 0, p = pos;
  return new ReadableStream({pull(ctl) {
    if (p >= end) return ctl.close();
    if (sent >= every) return ctl.error(new TypeError('network error'));
    const n = Math.min(1000, end - p);
    ctl.enqueue(zip.slice(p, p + n)); p += n; sent += n;
  }});
};

function check(c, label) {
  for (const f of charts) {
    const want = execFileSync('unzip', ['-p', path, f.name], {maxBuffer: 2 ** 31});
    const d = c.files.get(f.name);
    if (!d || Buffer.compare(Buffer.from(d), want)) throw new Error(label + ': ' + f.name + ' differs');
  }
  const left = [...c.files.keys()].filter(n => n.endsWith('.crswap') || n.startsWith(prefix + '_ta.v2020'));
  if (left.length) throw new Error(label + ': left over ' + left);
  if (!c.files.has('Other_osm.v20200101')) throw new Error(label + ': the other map is gone');
  console.log('ok', label);
}

(async () => {
  let t = await device();
  await F.install(t.dev, flaky(50000), files, prefix, quiet);
  check(t.c, 'connection broken every 50 KB (' + requests + ' requests)');
  const xml = Buffer.from(t.bn.files.get('packages.xml')).toString();
  const ta = charts.find(f => /_ta\./.test(f.name));
  if (ta && !xml.includes(ta.name + '</url>')) throw new Error('packages.xml not patched: ' + xml);
  console.log('ok packages.xml');

  // the drive goes away in the middle; a second run with the memo goes on
  t = await device();
  let memo = {}, writes = 0;
  t.c.failWrite = () => ++writes === 3;
  try {
    await F.install(t.dev, flaky(Infinity), files, prefix, {...quiet, save: m => memo = m});
    throw new Error('the failing drive went unnoticed');
  } catch (e) { if (e.name !== 'NotFoundError') throw e; }
  if (!Object.keys(memo).length) throw new Error('nothing remembered');
  t.c.failWrite = null;
  let skipped = 0;
  await F.install(t.dev, flaky(Infinity), files, prefix,
                  {...quiet, done: memo, onBytes: (n, s) => { if (s) skipped += n; }});
  if (!skipped) throw new Error('nothing skipped');
  check(t.c, 'went on after the drive failed, ' + Object.keys(memo).length + ' files kept');

  // remembered as done, but the file on the drive is short: written again
  const k = Object.keys(memo)[0];
  t.c.files.set(k, new Uint8Array(3));
  if ((await F.finished(t.dev, charts, memo))[k]) throw new Error('a short file was trusted');
  console.log('ok short file not trusted');

  // an original map: Remove keeps the original packages.xml, Install puts the
  // entries back into the country's <content>, with the folder from the original
  const entry = (dir, name) => '    <file>\n     <url>' + dir + name + '</url>\n     <md5>0</md5>\n' +
    '     <size>1</size>\n     <destination_path>%drive_0%/Bikenav/Map/Countries</destination_path>\n' +
    '     <offset>0</offset>\n    </file>\n';
  const block = (id, name, body) => '   <content>\n    <id>' + id + '</id>\n    <description>' + name +
    '</description>\n    <version>5130</version>\n' + body + '   </content>\n';
  const original = '<root>\n <package>\n  <type>Map</type>\n  <release>\n' +
    block(1, prefix.replace(/_/g, ' '), entry('content/1/9/', prefix + '_osm.v20210916') +
                                        entry('content/1/9/', prefix + '_osmpoint.v20210916')) +
    block(2, 'Other', entry('content/1/8/', 'Other_osm.v20200101')) +
    '  </release>\n </package>\n</root>\n';
  t = await device();
  const text = n => Buffer.from(t.bn.files.get(n)).toString();
  t.bn.files.set('packages.xml', Buffer.from(original));
  t.c.files.set(prefix + '_osm.v20210916', new Uint8Array(5));
  await F.removeMap(t.dev, prefix, () => {});
  const removed = text('packages.xml');
  if (text('packages.orig.xml') !== original) throw new Error('Remove did not keep the original');
  if (removed.includes(prefix + '_') || !removed.includes('Other_osm')) throw new Error('Remove: ' + removed);
  console.log('ok Remove keeps packages.orig.xml');
  const written = await F.install(t.dev, flaky(Infinity), files, prefix, quiet);
  const want = Object.values(written).sort((a, b) => a.name < b.name ? -1 : 1)
    .map(w => entry('content/1/9/', w.name).replace('<md5>0', '<md5>' + w.md5).replace('<size>1', '<size>' + w.size));
  if (text('packages.xml') !== original.replace(/(<description>[^<]*<\/description>\n[^\n]*\n)[\s\S]*?(   <\/content>)/,
                                                  '$1' + want.join('') + '$2'))
    throw new Error('entries not put back: ' + text('packages.xml'));
  console.log('ok Install puts ' + want.length + ' entries back');

  // the same, but packages.orig.xml was made after the Remove (older
  // installer) or is missing: the url gets the folder content/
  for (const orig of [removed, null]) {
    t = await device();
    t.bn.files.set('packages.xml', Buffer.from(removed));
    if (orig) t.bn.files.set('packages.orig.xml', Buffer.from(orig));
    await F.install(t.dev, flaky(Infinity), files, prefix, quiet);
    const x = text('packages.xml');
    if (x.split('<file>').length - 1 !== charts.length + 1 || !x.includes('<url>content/' + charts[0].name + '</url>'))
      throw new Error('entries not added: ' + x);
  }
  console.log('ok without the original folder');

  // a map the device never had gets a <content> of its own after the last
  // one of the Map package, and Remove takes it out again
  t = await device();
  const none = removed.replace(/<description>[^<]*<\/description>/, '<description>Elsewhere</description>');
  t.bn.files.set('packages.xml', Buffer.from(none));
  const w2 = await F.install(t.dev, flaky(Infinity), files, prefix, quiet);
  const own = '   <content>\n    <id>9000000</id>\n    <description>' + prefix.replace(/_/g, ' ') +
    '</description>\n    <version>5130</version>\n    <icon_url>content/icon/flag/' + prefix + '.png</icon_url>\n' +
    Object.values(w2).sort((a, b) => a.name < b.name ? -1 : 1)
      .map(w => entry('content/', w.name).replace('<md5>0', '<md5>' + w.md5).replace('<size>1', '<size>' + w.size)).join('') +
    '   </content>\n';
  if (text('packages.xml') !== none.replace('  </release>', own + '  </release>'))
    throw new Error('no <content> for a new map: ' + text('packages.xml'));
  await F.removeMap(t.dev, prefix, () => {});
  if (text('packages.xml') !== none) throw new Error('Remove left the new <content>: ' + text('packages.xml'));
  console.log('ok a new map gets its own <content>, Remove takes it out');

  // a packages.xml without a Map package (a Teasi One2 card in a PRO) gets
  // one after the Basemap package, and Remove takes it out with the map
  t = await device();
  const pkg = (id, name, type) => ' <package>\n  <id>' + id + '</id>\n  <name>' + name + '</name>\n  <type>' + type +
    '</type>\n  <group>EU_OSM_TA</group>\n  <release>\n   <id>9' + id + '</id>\n   <version>5010</version>\n  </release>\n </package>\n';
  const one2 = '<root>\n' + pkg(12, 'Teasi One2 Software Update', 'Software') +
               pkg(13, 'Teasi One2 Basemap Update', 'Basemap') + '</root>\n';
  t.bn.files.set('packages.xml', Buffer.from(one2));
  await F.install(t.dev, flaky(Infinity), files, prefix, quiet);
  const x3 = text('packages.xml');
  const head = x3.slice(one2.length - '</root>\n'.length).replace(/<date>[^<]*</, '<date><');
  if (!x3.startsWith(one2.replace('</root>\n', '')) ||
      !head.startsWith(' <package>\n  <id>14</id>\n  <name>Teasi One2 Map Update</name>\n' +
                       '  <description>Teasi One2 Map Update Package</description>\n  <type>Map</type>\n' +
                       '  <image_url></image_url>\n  <icon_url></icon_url>\n  <group>EU_OSM_TA</group>\n' +
                       '  <release>\n   <id>9000000</id>\n   <version>5130</version>\n   <date><\/date>\n' +
                       '   <note>Teasi Europe Map</note>\n   <content>\n    <id>9000000</id>\n') ||
      x3.split('<file>').length - 1 !== charts.length || !x3.endsWith('   </content>\n  </release>\n </package>\n</root>\n'))
    throw new Error('no Map package made: ' + x3);
  await F.removeMap(t.dev, prefix, () => {});
  if (text('packages.xml') !== one2) throw new Error('Remove left the Map package: ' + text('packages.xml'));
  console.log('ok a missing Map package is made, Remove takes it out');

  // files that packages.xml does not list: a complete map goes into it, what
  // an unfinished install left goes with its map, a file of no map goes too
  t = await device();
  t.bn.files.set('packages.xml', Buffer.from(original));
  const third = new Uint8Array(3000).map((_, i) => i * 7);
  t.c.files.set('Third_osm.v20261008', third);
  t.c.files.set(prefix + '_osm.v20261008', new Uint8Array(0));
  t.c.files.set('notes.txt', new Uint8Array(2));
  const odd = await F.unlisted(t.dev);
  const json = JSON.stringify(odd, Object.keys(odd).sort().concat('files', 'broken'));
  if (json !== JSON.stringify({'': {files: ['notes.txt'], broken: ['notes.txt']},
                               [prefix]: {files: [prefix + '_ta.v20200101', prefix + '_osm.v20261008'],
                                          broken: [prefix + '_osm.v20261008']},
                               Third: {files: ['Third_osm.v20261008'], broken: []}}))
    throw new Error('unlisted: ' + json);
  await F.register(t.dev, 'Third', () => {});
  const sum = new F.PackageSum(); sum.add(third);
  if (!text('packages.xml').includes('<description>Third</description>') ||
      !text('packages.xml').includes('<url>content/Third_osm.v20261008</url>\n     <md5>' + sum.md5() +
                                     '</md5>\n     <size>3000</size>'))
    throw new Error('register: ' + text('packages.xml'));
  await F.removeMap(t.dev, prefix, () => {});
  await F.removeFiles(t.dev, odd[''].files, () => {});
  if (Object.keys(await F.unlisted(t.dev)).length) throw new Error('still unlisted: ' + JSON.stringify(await F.unlisted(t.dev)));
  console.log('ok unlisted files: Third added, the unfinished ' + prefix + ' and notes.txt removed');

  // the file prefix is what the device's map list translates; a map under the
  // old prefix (CzechRepublic) is the same country, and its entries and the
  // name of its <content> go over to the new files
  const names = {Czech_Republic: 'Czech Republic', Alabama_USA: 'Alabama (United States)',
                 Alberta_Canada: 'Alberta (Canada)', United_Kingdom: 'United Kingdom', Denmark: 'Denmark',
                 'New_South_Wales_(Australia)': 'New South Wales (Australia)'};
  for (const [p, n] of Object.entries(names))
    if (F.countryName(p) !== n) throw new Error(p + ' -> ' + F.countryName(p));
  for (const [a, b] of [['CzechRepublic', 'Czech_Republic'], ['Alabama_UnitedStates', 'Alabama_USA'],
                        ['GreatBritain', 'United_Kingdom'], ['PuertoRico', 'Puerto_Rico_USA'],
                        ['NewSouthWales_(Australia)', 'New_South_Wales_(Australia)']])
    if (!F.same(a, b)) throw new Error(a + ' is not ' + b);
  if (F.same('Georgia', 'Georgia_USA') || F.same('Guinea', 'Guinea_Bissau')) throw new Error('same() too wide');
  // prefixes of the firmware's table are the same country only with the same key
  const table = [...fs.readFileSync(__dirname + '/../rust/src/chart.rs', 'utf8')
    .matchAll(/^    \("[^"]*", \d+, "[^"]*", "([^"]*)"\),$/gm)].map(m => m[1]);
  for (const p of new Set(table))
    for (const q of table.filter(q => F.same(p, q) && F.countryName(q).toLowerCase() !== F.countryName(p).toLowerCase()))
      throw new Error(p + ' and ' + q + ' collide');
  const cz = block(9000001, 'CzechRepublic', entry('content/', 'CzechRepublic_osm.v20261008'));
  const czXml = original.replace('  </release>', cz + '  </release>');
  const p2 = F.patchPackages(czXml, 'Czech_Republic', {osm: {name: 'Czech_Republic_osm.v20261101', md5: 'ab', size: 9}});
  if (p2.xml !== czXml.replace('>CzechRepublic<', '>Czech Republic<')
                      .replace('CzechRepublic_osm.v20261008</url>\n     <md5>0</md5>\n     <size>1',
                               'Czech_Republic_osm.v20261101</url>\n     <md5>ab</md5>\n     <size>9'))
    throw new Error('old prefix not replaced: ' + p2.xml);
  console.log('ok country names');

  // the zip changed on the server: stop, do not retry
  t = await device();
  const stale = async () => { throw Object.assign(new Error('changed'), {stale: true}); };
  try {
    await F.install(t.dev, stale, files, prefix, quiet);
    throw new Error('the changed zip went unnoticed');
  } catch (e) { if (!e.stale) throw e; }
  console.log('ok changed zip stops');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
