import type { Commits } from './laneRows';

/** Gives numbers from 0 up to 1 that depend on the seed only (mulberry32). */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * Makes a graph of so many commits: beginnings in its middle, merges of up to five parents,
 * branches of any length, and commits nothing leads to. Its numbers are the rows.
 */
export function randomCommits(count: number, seed: number): Commits {
  const random = seeded(seed);
  return Array.from({ length: count }, (_, row) => {
    const left = count - row - 1;
    const kind = random();
    const wanted = kind < 0.05 ? 0 : kind < 0.75 ? 1 : (2 + random() * 4) | 0;
    const reach = random() < 0.8 ? Math.min(left, 12) : left;
    const parents = new Set<number>();
    for (let tries = 0; tries < wanted && reach > 0; tries++) {
      parents.add(row + 1 + Math.floor(random() * reach));
    }
    return [row, [...parents]] as const;
  });
}
