// MD5 for packages.xml, CRC-32 for the zip.

const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
const R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

// RFC 1321; it only ever sees 2 KB here
export function md5(data: Uint8Array): string {
  const len = data.length;
  const total = (((len + 8) >> 6) + 1) * 64;
  const buf = new Uint8Array(total);
  buf.set(data);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, (len * 8) >>> 0, true);
  dv.setUint32(total - 4, Math.floor(len / 0x20000000), true);
  let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let off = 0; off < total; off += 64) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const s = R[(i >> 4) * 4 + (i & 3)];
      const x = (a + f + K[i] + dv.getUint32(off + g * 4, true)) | 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    h = [(h[0] + a) | 0, (h[1] + b) | 0, (h[2] + c) | 0, (h[3] + d) | 0];
  }
  return h
    .map((v) => [0, 8, 16, 24].map((s) => ((v >>> s) & 255).toString(16).padStart(2, '0')).join(''))
    .join('');
}

const CRC = Int32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

export function crc32(crc: number, b: Uint8Array): number {
  crc = ~crc;
  for (let i = 0; i < b.length; i++) crc = CRC[(crc ^ b[i]) & 255] ^ (crc >>> 8);
  return ~crc;
}

// What packages.xml checks (docs/CHART_FILES.md 5.4): size, and the MD5 of
// file[0x44:0x444] + file[-0x400:].  Fed the file in order, chunk by chunk.
export class PackageSum {
  size = 0;
  private head: Uint8Array[] = [];
  private tail = new Uint8Array(0);

  add(c: Uint8Array) {
    const lo = Math.max(0x44, this.size);
    const hi = Math.min(0x444, this.size + c.length);
    if (lo < hi) this.head.push(c.slice(lo - this.size, hi - this.size));
    this.tail = c.length >= 0x400 ? c.slice(-0x400) : concat(this.tail, c).slice(-0x400);
    this.size += c.length;
  }

  md5() {
    return md5(concat(...this.head, this.tail));
  }
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
