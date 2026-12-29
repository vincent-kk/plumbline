import type { Sha } from '#core/tools/git';
import { COMMITS_KEPT } from '../../constants/commitsKept';

/** Commits that must not be lost now. */
export interface CommitsInUse {
  readonly place: string;
  readonly commits: Iterable<Sha>;
}

/** What is remembered of commits by the place that it holds for, such as a git folder. */
export interface CommitMemory<T> {
  /** Gives what is remembered, and counts as a use. */
  get(place: string, commit: Sha): T | undefined;
  has(place: string, commit: Sha): boolean;
  /** Remembers it in place of what was there. What was used longest ago can be lost by it. */
  set(place: string, commit: Sha, value: T): void;
  /** Changes all that is remembered for a place, which counts as no use. */
  changeAll(place: string, change: (value: T) => T): void;
  /** Forgets the places whose names begin with a text. */
  forget(beginning: string): void;
}

interface Entry<T> {
  value: T;
  usedAt: number;
}

/** So much more than the limit is taken before some go, since finding the oldest means to look through all. */
const SLACK = 1 / 10;

/**
 * Creates a memory that keeps the commits used last. Whoever waits between two uses has to name its commits as in use, or
 * to keep what it has got.
 * @param options.inUse - Gives the commits that stay, however many they are; asked only when some have to go.
 * @param options.limit - How many are kept, for all places together.
 */
export function createCommitMemory<T>({
  inUse = () => [],
  limit = COMMITS_KEPT,
}: {
  readonly inUse?: (() => Iterable<CommitsInUse>) | undefined;
  readonly limit?: number | undefined;
} = {}): CommitMemory<T> {
  const places = new Map<string, Map<Sha, Entry<T>>>();
  const slack = Math.ceil(limit * SLACK);
  let uses = 0;
  let count = 0;
  let mostNow = limit + slack;
  const use = (place: string, commit: Sha) => {
    const entry = places.get(place)?.get(commit);
    if (entry !== undefined) {
      entry.usedAt = ++uses;
    }
    return entry;
  };
  const dropOldest = () => {
    const before = uses;
    for (const { commits, place } of inUse()) {
      for (const commit of commits) {
        use(place, commit);
      }
    }
    const oldest = [...places.values()]
      .flatMap((known) =>
        [...known].map(([commit, { usedAt }]) => ({ known, commit, usedAt })),
      )
      .filter(({ usedAt }) => usedAt <= before)
      .sort((a, b) => a.usedAt - b.usedAt)
      .slice(0, count - limit);
    oldest.forEach(({ commit, known }) => known.delete(commit));
    count -= oldest.length;
    // While nothing can go, it is not looked through for each commit that comes.
    mostNow = Math.max(count, limit) + slack;
  };
  return {
    get: (place, commit) => use(place, commit)?.value,
    has: (place, commit) => places.get(place)?.has(commit) ?? false,
    set: (place, commit, value) => {
      const entry = use(place, commit);
      if (entry !== undefined) {
        entry.value = value;
        return;
      }
      const known = places.get(place) ?? new Map<Sha, Entry<T>>();
      places.set(place, known);
      known.set(commit, { value, usedAt: ++uses });
      count += 1;
      if (count > mostNow) {
        dropOldest();
      }
    },
    changeAll: (place, change) =>
      places.get(place)?.forEach((entry) => {
        entry.value = change(entry.value);
      }),
    forget: (beginning) => {
      for (const [place, known] of places) {
        if (place.startsWith(beginning)) {
          places.delete(place);
          count -= known.size;
        }
      }
      mostNow = Math.max(count, limit) + slack;
    },
  };
}
