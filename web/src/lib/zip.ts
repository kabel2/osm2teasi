// Reading the map zips.  build_world.sh writes stored zips (zip -0) with
// the sizes in the local headers, so each file can be read straight out of
// the zip by its offset, from the server by range requests.
import { concat } from './checksum.ts';

export interface ZipEntry {
  name: string;
  size: number;
  crc: number;
  offset: number;
}

// A stream of the zip from `pos` up to `end`.
export type Open = (pos: number, end: number) => Promise<ReadableStream<Uint8Array>>;
// Waits out a broken connection before the next attempt, or throws to give up.
export type Wait = (attempt: number, error: Error) => Promise<void>;

// An error worth trying again (a broken connection), or one that says the zip
// changed on the server meanwhile.
export class FetchError extends Error {
  constructor(
    message: string,
    readonly retry = false,
    readonly stale = false,
  ) {
    super(message);
  }
}

// The file list from the central directory, given the last bytes of the zip.
export function centralDirectory(tail: Uint8Array, zipSize: number): ZipEntry[] {
  const dv = new DataView(tail.buffer, tail.byteOffset, tail.length);
  let e = tail.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const count = dv.getUint16(e + 10, true);
  const cdOffset = dv.getUint32(e + 16, true);
  if (cdOffset === 0xffffffff) throw new Error('zip64 is not supported');
  let p = cdOffset - (zipSize - tail.length);
  if (p < 0) throw new Error('central directory out of reach');
  const files: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('broken central directory');
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true);
    const size = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(tail.subarray(p + 46, p + 46 + nlen));
    if (method !== 0) throw new Error(`${name}: compressed, expected a stored zip`);
    if (size === 0xffffffff || offset === 0xffffffff) throw new Error('zip64 is not supported');
    files.push({ name, size, crc, offset });
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

// fetch() fails with a TypeError when the connection breaks
const retryable = (e: unknown) => e instanceof TypeError || (e instanceof FetchError && e.retry);

// Bytes [start, end) of the zip as chunks.  When the connection breaks,
// `wait` pauses (or throws to give up) and the stream is opened again where
// it stopped.
export async function* bytes(open: Open, start: number, end: number, wait: Wait) {
  let pos = start;
  let attempt = 0;
  while (pos < end) {
    let r: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      r = (await open(pos, end)).getReader();
      for (;;) {
        const { value, done } = await r.read();
        if (done) break;
        const c = value.length > end - pos ? value.subarray(0, end - pos) : value;
        pos += c.length;
        attempt = 0;
        yield c;
        if (pos >= end) break;
      }
      if (pos < end) throw new FetchError('the download ended early', true);
    } catch (e) {
      if (!retryable(e)) throw e;
      await wait(++attempt, e as Error);
    } finally {
      r?.cancel().catch(() => {});
    }
  }
}

async function readAll(open: Open, start: number, end: number, wait: Wait) {
  const parts: Uint8Array[] = [];
  for await (const c of bytes(open, start, end, wait)) parts.push(c.slice());
  return concat(...parts);
}

// Where the data of a file starts: after its local header, whose extra field
// need not match the central directory's.
export async function dataStart(open: Open, f: ZipEntry, wait: Wait) {
  const h = await readAll(open, f.offset, f.offset + 30, wait);
  const v = new DataView(h.buffer);
  if (v.getUint32(0, true) !== 0x04034b50) throw new Error(`${f.name}: no local header where expected`);
  return f.offset + 30 + v.getUint16(26, true) + v.getUint16(28, true);
}
