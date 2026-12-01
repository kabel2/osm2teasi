// Writing a map zip onto the device.
import { concat, crc32, PackageSum } from './checksum.ts';
import { CHART } from './countries.ts';
import { backup, child, type Device, type Log, oldFiles, readText, writeText } from './device.ts';
import { type Layers, patchPackages, type Written } from './packages.ts';
import { bytes, dataStart, type Open, type Wait, type ZipEntry } from './zip.ts';

export interface InstallOptions {
  log: Log;
  // bytes written, or skipped because an earlier run had written them
  onBytes: (n: number, skipped?: boolean) => void;
  wait: Wait;
  // files an earlier, interrupted run of the same zip wrote, by name
  done?: Record<string, Written>;
  // called after each file with what is done so far
  save?: (done: Record<string, Written>) => void;
}

// Write the chart files of a zip into Countries.  `open(pos, end)` reads the
// zip from pos, `files` is its central directory.  Its old files are deleted
// first, the device has no room for two copies of a big country -- except
// those in `done`: written completely by an earlier, interrupted run of the
// same zip.
export async function install(
  dev: Device,
  open: Open,
  files: ZipEntry[],
  prefix: string,
  { log, onBytes, wait, done = {}, save = () => {} }: InstallOptions,
): Promise<Layers> {
  const charts = files.filter((f) => CHART.test(f.name));
  for (const f of charts)
    if (CHART.exec(f.name)?.[1] !== prefix) throw new Error(`${f.name} does not belong to ${prefix}`);
  const keep = await finished(dev, charts, done);
  const pk = await readText(dev.bikenav, 'packages.xml');
  await backup(dev, pk?.text, log);
  for (const name of await oldFiles(dev, prefix)) {
    if (keep[name]) continue;
    await dev.countries.removeEntry(name);
    log(`deleted ${name}`);
  }
  const written: Layers = {};
  for (const f of charts) {
    const layer = (CHART.exec(f.name) as RegExpExecArray)[2].toLowerCase();
    if (keep[f.name]) {
      written[layer] = keep[f.name];
      onBytes(f.size, true);
      log(`already there: ${f.name}`);
      continue;
    }
    written[layer] = await writeFile(dev, open, f, wait, onBytes);
    save(Object.fromEntries(Object.values(written).map((x) => [x.name, x])));
    log(`wrote ${f.name}`);
  }
  if (pk) {
    const orig = await readText(dev.bikenav, 'packages.orig.xml');
    const p = patchPackages(pk.text, prefix, written, orig?.text);
    if (p.changed.length || p.removed.length || p.added.length) {
      await writeText(dev.bikenav, pk.name, p.xml);
      log(
        `packages.xml: ${p.changed.length} entries updated, ${p.added.length} added, ` +
          `${p.removed.length} removed`,
      );
    }
  }
  return written;
}

// One file out of the zip, checked against its CRC.  Written in batches of
// 4 MB; a file that fails is taken off the device again.
async function writeFile(
  dev: Device,
  open: Open,
  f: ZipEntry,
  wait: Wait,
  onBytes: InstallOptions['onBytes'],
): Promise<Written> {
  const start = await dataStart(open, f, wait);
  const w = await (await dev.countries.getFileHandle(f.name, { create: true })).createWritable();
  const sum = new PackageSum();
  let crc = 0;
  let batch: Uint8Array[] = [];
  let n = 0;
  try {
    for await (const c of bytes(open, start, start + f.size, wait)) {
      crc = crc32(crc, c);
      sum.add(c);
      batch.push(c.slice());
      n += c.length;
      onBytes(c.length);
      if (n >= 4 << 20) {
        await w.write(concat(...batch));
        batch = [];
        n = 0;
      }
    }
    if (n) await w.write(concat(...batch));
    if (crc >>> 0 !== f.crc) throw new Error(`${f.name}: checksum mismatch, the download is damaged`);
    await w.close();
  } catch (err) {
    await w.abort().catch(() => {});
    await dev.countries.removeEntry(f.name).catch(() => {});
    throw err;
  }
  return { name: f.name, size: sum.size, md5: sum.md5() };
}

// The files of `done` that are on the device in full.  The browser writes
// into a .crswap and renames it only on close, which comes after the
// checksum, so a file with its own name is complete.
export async function finished(dev: Device, charts: ZipEntry[], done: Record<string, Written>) {
  const keep: Record<string, Written> = {};
  for (const f of charts) {
    const d = done[f.name];
    const h = d && (await child(dev.countries, f.name, 'file'));
    if (h && d.size === f.size && (await h.getFile()).size === f.size) keep[f.name] = d;
  }
  return keep;
}
