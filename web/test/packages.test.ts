import { describe, expect, it } from 'vitest';
import { listedFiles, patchPackages } from '../src/lib/packages.ts';
import { element, parse } from '../src/lib/xml.ts';

const entry = (url: string, md5 = '0', size = '1') =>
  `    <file>\n     <url>${url}</url>\n     <md5>${md5}</md5>\n     <size>${size}</size>\n` +
  '     <destination_path>%drive_0%/Bikenav/Map/Countries</destination_path>\n' +
  '     <offset>0</offset>\n    </file>\n';
const block = (id: number, name: string, body: string) =>
  `   <content>\n    <id>${id}</id>\n    <description>${name}</description>\n` +
  `    <version>5130</version>\n${body}   </content>\n`;
const map = (body: string) =>
  `<root>\n <package>\n  <type>Map</type>\n  <release>\n${body}  </release>\n </package>\n</root>\n`;

describe('xml', () => {
  it('writes back what it read, byte for byte', () => {
    const x =
      '<?xml version="1.0"?>\r\n<!-- a -->\r\n<root a="1">\r\n\t<x>a &amp; b</x><y/>\r\n  <z>\r\n</z></root>\r\n';
    expect(parse(x).toString()).toBe(x);
    expect(parse(x).find('x')[0].text).toBe('a & b');
  });

  it('says where it is broken', () => {
    expect(() => parse('<root><a></b></root>')).toThrow('</b> at 9 closes <a>');
    expect(() => parse('<root><a>')).toThrow('<a> is not closed');
  });

  it('takes an element out with its line', () => {
    const doc = parse('<r>\n  <a>1</a>\n  <b>2</b>\n</r>');
    doc.find('a')[0].remove();
    expect(doc.toString()).toBe('<r>\n  <b>2</b>\n</r>');
  });

  it('puts an element on a line of its own', () => {
    const doc = parse('<r>\r\n  <a>1</a>\r\n</r>');
    doc.elements()[0].append(element('<b>2</b>'), '  ');
    doc.find('a')[0].after(element('<c/>'));
    expect(doc.toString()).toBe('<r>\r\n  <a>1</a>\r\n  <c/>\r\n  <b>2</b>\r\n</r>');
  });
});

describe('patchPackages', () => {
  const germany = block(
    20322,
    'Germany',
    entry('content/1/1/Germany_osm.v20210916') + entry('content/1/1/Germany_ta.v20210916'),
  );

  it('points the entries of the map at the new files and drops the rest', () => {
    const p = patchPackages(map(germany), 'Germany', {
      osm: { name: 'Germany_osm.v20261201', md5: 'ab', size: 9 },
    });
    expect(p.xml).toBe(map(block(20322, 'Germany', entry('content/1/1/Germany_osm.v20261201', 'ab', '9'))));
    expect(p).toMatchObject({
      changed: ['Germany_osm.v20210916'],
      removed: ['Germany_ta.v20210916'],
      added: [],
    });
  });

  it('leaves other maps and the software alone', () => {
    const x = `<root>\n <package>\n  <type>Software</type>\n  <release>\n${block(
      1,
      'App',
      entry('content/bikenav.exe'),
    )}  </release>\n </package>\n${map(germany).slice('<root>\n'.length)}`;
    expect(patchPackages(x, 'Denmark', {}).xml).toBe(x);
    expect(listedFiles(x)).toEqual(['bikenav.exe', 'Germany_osm.v20210916', 'Germany_ta.v20210916']);
  });

  it('a map under the old prefix (CzechRepublic) is the same country and gets the new name', () => {
    const cz = block(9000001, 'CzechRepublic', entry('content/CzechRepublic_osm.v20261008'));
    const p = patchPackages(map(germany + cz), 'Czech_Republic', {
      osm: { name: 'Czech_Republic_osm.v20261101', md5: 'ab', size: 9 },
    });
    expect(p.xml).toBe(
      map(
        germany + block(9000001, 'Czech Republic', entry('content/Czech_Republic_osm.v20261101', 'ab', '9')),
      ),
    );
  });

  it('takes out a <content> of its own when its last file goes, an original one stays', () => {
    const own = block(9000000, 'Burundi', entry('content/Burundi_osm.v20261008'));
    expect(patchPackages(map(germany + own), 'Burundi', {}).xml).toBe(map(germany));
    expect(patchPackages(map(germany), 'Germany', {}).xml).toBe(map(block(20322, 'Germany', '')));
  });

  it('keeps CRLF', () => {
    const x = map(germany).replace(/\n/g, '\r\n');
    const p = patchPackages(x, 'Burundi', { osm: { name: 'Burundi_osm.v20261201', md5: 'ab', size: 9 } });
    expect(p.xml.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(patchPackages(p.xml, 'Burundi', {}).xml).toBe(x);
  });
});
