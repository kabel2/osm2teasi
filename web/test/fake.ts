// A Teasi in memory, a map zip made on the spot and a server that keeps
// dropping the connection.
import { crc32 } from '../src/lib/checksum.ts';
import type { DirHandle, FileHandle, Writable } from '../src/lib/device.ts';
import type { Open } from '../src/lib/zip.ts';

// Like Chrome, a file is written into a .crswap and gets its name on close.
export class FakeFile implements FileHandle {
  readonly kind = 'file';
  constructor(
    readonly dir: FakeDir,
    readonly name: string,
  ) {}

  async getFile() {
    return new Blob([this.dir.files.get(this.name) as Uint8Array<ArrayBuffer>]);
  }

  async createWritable(): Promise<Writable> {
    const { dir, name } = this;
    const swap = `${name}.crswap`;
    const parts: Uint8Array[] = [];
    const joined = () => Buffer.concat(parts);
    dir.files.set(swap, new Uint8Array(0));
    return {
      write: async (x) => {
        if (dir.failWrite?.()) throw new DOMException('the drive is gone', 'NotFoundError');
        parts.push(typeof x === 'string' ? Buffer.from(x) : x.slice());
        dir.files.set(swap, joined());
      },
      close: async () => {
        dir.files.delete(swap);
        dir.files.set(name, new Uint8Array(joined()));
      },
      abort: async () => {
        dir.files.delete(swap);
      },
    };
  }
}

export class FakeDir implements DirHandle {
  readonly kind = 'directory';
  files = new Map<string, Uint8Array>();
  dirs = new Map<string, FakeDir>();
  failWrite: (() => boolean) | null = null;
  constructor(readonly name: string) {}

  async *entries(): AsyncGenerator<[string, FakeFile | FakeDir]> {
    yield* this.dirs;
    for (const n of [...this.files.keys()]) yield [n, new FakeFile(this, n)];
  }

  async getFileHandle(n: string, o?: { create?: boolean }) {
    if (!this.files.has(n)) {
      if (!o?.create) throw new DOMException(n, 'NotFoundError');
      this.files.set(n, new Uint8Array(0));
    }
    return new FakeFile(this, n);
  }

  async removeEntry(n: string) {
    this.files.delete(n);
  }

  text(n: string) {
    return Buffer.from(this.files.get(n) ?? []).toString();
  }

  set(n: string, text: string | Uint8Array) {
    this.files.set(n, typeof text === 'string' ? Buffer.from(text) : text);
  }
}

// A Teasi drive: BikeNav/Map/Countries.
export function teasi() {
  const root = new FakeDir('TEASI');
  const bn = new FakeDir('BikeNav');
  const map = new FakeDir('Map');
  const c = new FakeDir('Countries');
  root.dirs.set('BikeNav', bn);
  bn.dirs.set('Map', map);
  map.dirs.set('Countries', c);
  return { root, bn, c };
}

// A stored zip as build_world.sh writes it; the local headers carry an extra
// field the central directory does not have.
export function makeZip(entries: [string, Uint8Array][]): Uint8Array {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name);
    const crc = crc32(0, data) >>> 0;
    const extra = Buffer.alloc(8);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(10, 4);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(n.length, 26);
    h.writeUInt16LE(extra.length, 28);
    local.push(h, n, extra, Buffer.from(data));
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(10, 4);
    c.writeUInt16LE(10, 6);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + extra.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, cd, end]));
}

// Reads `zip` from pos, and breaks the connection every `every` bytes.
export function flaky(zip: Uint8Array, every = Number.POSITIVE_INFINITY, counter = { requests: 0 }): Open {
  return async (pos, end) => {
    counter.requests++;
    let sent = 0;
    let p = pos;
    return new ReadableStream<Uint8Array>({
      pull(ctl) {
        if (p >= end) return ctl.close();
        if (sent >= every) return ctl.error(new TypeError('network error'));
        const n = Math.min(1000, end - p);
        ctl.enqueue(zip.slice(p, p + n));
        p += n;
        sent += n;
      },
    });
  };
}
