import type { RowPiece } from '../../types/placedRows';
import { laneRows, type Commits } from './laneRows';

/** A full id that tells its number. */
export const idOf = (commit: number): string =>
  commit.toString(16).padStart(40, '0');

/**
 * Cuts commits into pieces as the data gives them: each names the ids that it is the first to
 * mention. The numbers have to be in the order in which they are mentioned.
 * @param sizes - How many rows each piece has; the last takes the rest.
 */
export function piecesOf(
  commits: Commits,
  sizes: readonly number[] = [],
): readonly RowPiece[] {
  let first = 0;
  let named = 0;
  return [...sizes, Infinity].map((size) => {
    const rows = commits.slice(first, first + size);
    first += rows.length;
    const numbers = rows.flatMap(([commit, parents]) => [commit, ...parents]);
    const end = Math.max(named, ...numbers.map((one) => one + 1));
    const ids = Array.from({ length: end - named }, (_, at) =>
      idOf(named + at),
    );
    named = end;
    return {
      ...laneRows(rows),
      flags: Uint8Array.from(rows, ([, { length }]) => (length > 1 ? 1 : 0)),
      newIds: Uint8Array.from(Buffer.from(ids.join(''), 'hex')),
      idBytes: 20,
    };
  });
}

/** Gives commits the numbers in the order in which they are mentioned, as the data does. */
export function renumbered(commits: Commits): Commits {
  const numbers = new Map<number, number>();
  const numberOf = (commit: number) => {
    const known = numbers.get(commit) ?? numbers.size;
    numbers.set(commit, known);
    return known;
  };
  return commits.map(([commit, parents]) => [
    numberOf(commit),
    parents.map(numberOf),
  ]);
}
