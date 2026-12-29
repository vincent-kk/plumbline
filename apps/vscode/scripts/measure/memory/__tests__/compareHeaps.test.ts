import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { writeHeapSnapshot } from 'node:v8';
import { describe, expect, it } from 'vitest';
import { compareHeaps } from '../lib/compareHeaps';
import { readHeap } from '../lib/readHeap';

class Forgotten {
  constructor(readonly number: number) {}
}
/** What holds each of them; no other thing does, so every path to one leads through it. */
class Listener {
  constructor(readonly kept: Forgotten) {}
}
class Replaced {
  constructor(readonly number: number) {}
}
const many = <T>(make: (at: number) => T) =>
  Array.from({ length: 5_000 }, (_, at) => make(at));

describe('two snapshots of a heap', () => {
  it('tell what grew, how much and who holds it', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-heap-'));
    const written = (name: string) =>
      readHeap(writeHeapSnapshot(path.join(folder, name)));
    try {
      const registry = { listeners: new Map<number, Listener>() };
      let current = many((at) => new Replaced(at));
      const before = written('before.heapsnapshot');
      many((at) => registry.listeners.set(at, new Listener(new Forgotten(at))));
      current = many((at) => new Replaced(at + current.length));
      const grown = compareHeaps(before, written('after.heapsnapshot'), 1_000);
      const found = grown.find(({ name }) => name === 'Forgotten');
      expect(found?.count).toBe(5_000);
      // V8 can also reach the map from its stack, so what holds the map is not told for certain.
      expect(found?.held).toContain('Map.table');
      expect(found?.held).toMatch(/Listener\.kept$/);
      // As many of them went as came.
      expect(grown.some(({ name }) => name === 'Replaced')).toBe(false);
      expect(registry.listeners.size + current.length).toBe(10_000);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});
