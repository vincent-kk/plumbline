import type { Heap } from './readHeap';

/** Objects of one class that came between two snapshots and are still held. */
export interface Grown {
  readonly name: string;
  readonly count: number;
  readonly bytes: number;
  /** What holds most of them, from the outside in; the last few steps. */
  readonly held: string;
}

/** The steps of a path that are told; those near the roots are the same for everything. */
const STEPS = 9;
/** So many objects of a class are asked who holds them. */
const ASKED = 200;

/** Gives the text that stands in a list most often. */
function mostOften(texts: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const text of texts) {
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0] ?? '';
}

/**
 * Tells what a process holds in the later snapshot that it did not have in the earlier one, by class and largest first.
 * What was made meanwhile in the place of something else is in it too, so a class counts only as far as it grew.
 */
export function compareHeaps(
  before: Heap,
  after: Heap,
  most = 25,
): readonly Grown[] {
  const known = new Set<number>();
  const gone = new Map<string, { count: number; bytes: number }>();
  const came = new Map<string, { bytes: number; places: number[] }>();
  const later = new Set<number>();
  for (let at = 0; at < after.count; at++) {
    later.add(after.object(at).id);
  }
  for (let at = 0; at < before.count; at++) {
    const { bytes, id, name } = before.object(at);
    known.add(id);
    if (!later.has(id)) {
      const all = gone.get(name) ?? { count: 0, bytes: 0 };
      gone.set(name, { count: all.count + 1, bytes: all.bytes + bytes });
    }
  }
  for (let at = 0; at < after.count; at++) {
    const { bytes, id, name } = after.object(at);
    if (!known.has(id)) {
      const all = came.get(name) ?? { bytes: 0, places: [] };
      all.bytes += bytes;
      all.places.push(at);
      came.set(name, all);
    }
  }
  return [...came]
    .map(([name, { bytes, places }]) => {
      const left = gone.get(name) ?? { count: 0, bytes: 0 };
      return {
        ...{ name, places },
        count: places.length - left.count,
        bytes: bytes - left.bytes,
      };
    })
    .filter(({ count, bytes }) => count > 0 && bytes > 0)
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, most)
    .map(({ places, ...grown }) => {
      const step = Math.max(1, Math.floor(places.length / ASKED));
      const paths = places
        .filter((_, index) => index % step === 0)
        .map((at) => after.holders(at)?.slice(-STEPS).join(' > ') ?? 'nobody');
      return { ...grown, held: mostOften(paths) };
    });
}
