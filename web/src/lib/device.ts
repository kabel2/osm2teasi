// The Teasi as the browser sees it through the File System Access API.
import { concat, md5 } from './checksum.ts';
import { BATCHES, CHART, same } from './countries.ts';
import { type Layers, listedFiles, patchPackages, type Written } from './packages.ts';

// What of FileSystemDirectoryHandle and FileSystemFileHandle is used here,
// so that the tests can hand in a folder in memory.
export interface Writable {
  write(data: Uint8Array | string): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}
export interface FileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<Blob>;
  createWritable(): Promise<Writable>;
}
export interface DirHandle {
  readonly kind: 'directory';
  readonly name: string;
  entries(): AsyncIterable<[string, FileHandle | DirHandle]>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandle>;
  removeEntry(name: string): Promise<void>;
}

export interface Device {
  bikenav: DirHandle;
  countries: DirHandle;
  serial: string;
  model: string;
  supported: boolean; // a serial batch with the key the maps are made for
  // The highest map format the device software checks for, null when unknown.
  // The maps here are 0x1B62 (the 2021 software); the 2016 one wants 0x1B61.
  format: number | null;
}

// The map format the maps here are written in.
export const FORMAT = 0x1b62;

// bikenav.exe builds the format versions it compares a chart header against
// as `mov rd, #0x1b00` and a little later `orr rX, rd, #0x5a..0x6f`
// (ARM, little endian); the highest one is the format its chart loader wants
// (FUN_003f282c: 0x1B62 in the 2021 software, FUN_0038bbac: 0x1B61 in 2016).
export function formatOf(exe: Uint8Array): number | null {
  const v = new DataView(exe.buffer, exe.byteOffset, exe.byteLength);
  let best: number | null = null;
  for (let o = 0; o + 24 <= exe.length; o += 4) {
    const w = v.getUint32(o, true);
    if ((w & 0xffff0fff) >>> 0 !== 0xe3a00c1b) continue;
    const rd = (w >>> 12) & 15;
    for (let j = 1; j <= 5; j++) {
      const w2 = v.getUint32(o + 4 * j, true);
      const imm = w2 & 0xff;
      if ((w2 & 0xfff00f00) >>> 0 === 0xe3800000 && ((w2 >>> 16) & 15) === rd && imm >= 0x5a && imm < 0x70)
        best = Math.max(best ?? 0, 0x1b00 | imm);
    }
  }
  return best;
}

// What a change to the device did, for the page to put into words.
export type Event =
  | { what: 'kept' } // the original packages.xml as packages.orig.xml
  | { what: 'deleted' | 'already' | 'wrote'; name: string }
  | { what: 'packages'; changed: number; added: number; removed: number };
export type Log = (e: Event) => void;

async function child<K extends 'file' | 'directory'>(dir: DirHandle, name: string, kind: K) {
  for await (const [n, h] of dir.entries())
    if (n.toLowerCase() === name.toLowerCase() && h.kind === kind)
      return h as K extends 'file' ? FileHandle : DirHandle;
  return null;
}

// The picked folder may be the drive itself or BikeNav.
export async function openDevice(picked: DirHandle): Promise<Device> {
  const bikenav =
    picked.name.toLowerCase() === 'bikenav' ? picked : await child(picked, 'BikeNav', 'directory');
  if (!bikenav) throw new DeviceError('noBikeNav');
  const map = await child(bikenav, 'Map', 'directory');
  const countries = map && (await child(map, 'Countries', 'directory'));
  if (!countries) throw new DeviceError('noCountries');
  const dev: Device = { bikenav, countries, serial: '', model: '', supported: false, format: null };
  const id = await child(bikenav, 'deviceid.dat', 'file');
  if (id) {
    const b = new Uint8Array(await (await id.getFile()).arrayBuffer());
    const v = new DataView(b.buffer);
    const n = v.getUint32(0, true);
    dev.serial = new TextDecoder().decode(b.subarray(4, 4 + n));
    const m = v.getUint32(4 + n, true);
    dev.model = new TextDecoder('utf-16le').decode(b.subarray(8 + n, 8 + n + 2 * m));
  }
  dev.supported = BATCHES.includes(dev.serial.slice(0, 8));
  const program = await child(bikenav, 'Program', 'directory');
  const exe = program && (await child(program, 'bikenav.exe', 'file'));
  if (exe) dev.format = formatOf(new Uint8Array(await (await exe.getFile()).arrayBuffer()));
  return dev;
}

// A device that is not what the installer expects; the page words it.
export class DeviceError extends Error {
  constructor(readonly reason: 'noBikeNav' | 'noCountries') {
    super(reason);
  }
}

export interface InstalledMap {
  date: string;
  bytes: number;
  files: string[];
}

// Maps on the device, by file name prefix.
export async function installedMaps(dev: Device): Promise<Record<string, InstalledMap>> {
  const maps: Record<string, InstalledMap> = {};
  for await (const [name, h] of dev.countries.entries()) {
    const m = h.kind === 'file' && CHART.exec(name);
    if (!m || h.kind !== 'file') continue;
    maps[m[1]] ||= { date: '', bytes: 0, files: [] };
    const e = maps[m[1]];
    e.files.push(name);
    e.bytes += (await h.getFile()).size;
    if (m[3] > e.date) e.date = m[3];
  }
  return maps;
}

export interface Unlisted {
  files: string[];
  broken: string[];
}

// Files in Countries that packages.xml does not list: the device ignores them,
// the TAHUNA Tool calls them unknown and offers to delete every map.  By map
// prefix ('' for files of no map).  A broken file is empty or a .crswap, left
// by an install that did not finish (the browser creates a file under its
// name before writing it); the others were written in full, by an older
// installer for instance.
export async function unlisted(dev: Device): Promise<Record<string, Unlisted>> {
  const pk = await readText(dev.bikenav, 'packages.xml');
  if (!pk) return {};
  const listed = new Set(listedFiles(pk.text));
  const out: Record<string, Unlisted> = {};
  for await (const [name, h] of dev.countries.entries()) {
    if (h.kind !== 'file' || listed.has(name)) continue;
    const m = CHART.exec(name.replace(/\.crswap$/i, ''));
    const p = m ? m[1] : '';
    out[p] ||= { files: [], broken: [] };
    out[p].files.push(name);
    if (!m || name !== m[0] || !(await h.getFile()).size) out[p].broken.push(name);
  }
  return out;
}

// Size and checksum of a file on the device, as packages.xml carries them.
async function fileSum(h: FileHandle): Promise<Written> {
  const f = await h.getFile();
  const part = async (a: number, b?: number) => new Uint8Array(await f.slice(a, b).arrayBuffer());
  return {
    name: h.name,
    size: f.size,
    md5: md5(concat(await part(0x44, 0x444), await part(Math.max(0, f.size - 0x400)))),
  };
}

// Put the files of a map that are on the device into packages.xml.
export async function register(dev: Device, prefix: string, log: Log) {
  const written: Layers = {};
  for (const name of await oldFiles(dev, prefix)) {
    const m = CHART.exec(name);
    if (!m || name !== m[0]) continue;
    const l = m[2].toLowerCase();
    if (!written[l] || written[l].name < name)
      written[l] = await fileSum(await dev.countries.getFileHandle(name));
  }
  const pk = await readText(dev.bikenav, 'packages.xml');
  if (!pk || !Object.keys(written).length) return;
  await backup(dev, pk.text, log);
  const orig = await readText(dev.bikenav, 'packages.orig.xml');
  const p = patchPackages(pk.text, prefix, written, orig?.text);
  await writeText(dev.bikenav, pk.name, p.xml);
  log({ what: 'packages', changed: p.changed.length, added: p.added.length, removed: p.removed.length });
}

// The files of a map on the device, also those an earlier, interrupted
// write left and those under the prefix older zips had.
export async function oldFiles(dev: Device, prefix: string): Promise<string[]> {
  const out: string[] = [];
  for await (const [name, h] of dev.countries.entries()) {
    const m = CHART.exec(name.replace(/\.crswap$/i, ''));
    if (h.kind === 'file' && m && same(m[1], prefix)) out.push(name);
  }
  return out;
}

// Remove a map and its packages.xml entries.
export async function removeMap(dev: Device, prefix: string, log: Log) {
  await removeFiles(dev, await oldFiles(dev, prefix), log);
  const pk = await readText(dev.bikenav, 'packages.xml');
  if (!pk) return;
  const p = patchPackages(pk.text, prefix, {});
  if (!p.removed.length) return;
  await backup(dev, pk.text, log);
  await writeText(dev.bikenav, pk.name, p.xml);
  log({ what: 'packages', changed: p.changed.length, added: p.added.length, removed: p.removed.length });
}

export async function removeFiles(dev: Device, names: string[], log: Log) {
  for (const name of names) {
    await dev.countries.removeEntry(name);
    log({ what: 'deleted', name });
  }
}

// The first change to packages.xml keeps the original next to it.
export async function backup(dev: Device, text: string | undefined, log: Log) {
  if (text !== undefined && !(await child(dev.bikenav, 'packages.orig.xml', 'file'))) {
    await writeText(dev.bikenav, 'packages.orig.xml', text);
    log({ what: 'kept' });
  }
}

export async function readText(dir: DirHandle, name: string) {
  const h = await child(dir, name, 'file');
  return h ? { name: h.name, text: await (await h.getFile()).text() } : null;
}

export async function writeText(dir: DirHandle, name: string, text: string) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text);
  await w.close();
}

export { child };
