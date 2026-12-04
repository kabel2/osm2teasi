import { describe, expect, it } from 'vitest';
import { FORMAT, formatOf, openDevice } from '../src/lib/device.ts';
import { FakeDir, teasi } from './fake.ts';

// ARM words as bikenav.exe builds a format version: mov rd, #0x1b00, then a
// few instructions later orr rX, rd, #low
function exe(...lows: number[]) {
  const words = [0xe1a00000];
  for (const low of lows) words.push(0xe3a03c1b, 0xe5912004, 0xe3836000 | low, 0xe1a00000);
  words.push(0xe1a00000, 0xe1a00000, 0xe1a00000, 0xe1a00000, 0xe1a00000);
  const b = new Uint8Array(words.length * 4);
  const v = new DataView(b.buffer);
  words.forEach((w, i) => {
    v.setUint32(i * 4, w >>> 0, true);
  });
  return b;
}

describe('device software', () => {
  it('reads the highest map format bikenav.exe checks for', () => {
    expect(formatOf(exe(0x5a, 0x62, 0x5d))).toBe(0x1b62);
    expect(formatOf(exe(0x5d, 0x61, 0x5a))).toBe(0x1b61);
    expect(formatOf(exe())).toBe(null);
  });

  it('openDevice finds Program/bikenav.exe, without one the format is unknown', async () => {
    const t = teasi();
    expect((await openDevice(t.root)).format).toBe(null);
    const program = new FakeDir('Program');
    t.bn.dirs.set('Program', program);
    program.files.set('bikenav.exe', exe(0x61));
    const dev = await openDevice(t.root);
    expect(dev.format).toBe(0x1b61);
    expect(dev.format !== null && dev.format < FORMAT).toBe(true);
  });
});
