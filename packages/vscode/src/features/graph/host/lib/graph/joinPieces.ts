import type { GraphPiece } from '@plumbline/core/features/graph/data';

/**
 * Puts one list of numbers behind another.
 * @param List - The kind of both lists and of the one that is made.
 */
const joined = <Numbers extends Pick<Uint32Array, 'set'>>(
  List: new (length: number) => Numbers,
  one: ArrayLike<number>,
  other: ArrayLike<number>,
): Numbers => {
  const all = new List(one.length + other.length);
  all.set(one);
  all.set(other, one.length);
  return all;
};

/**
 * Joins the first pieces of a graph into one, as if they had come so.
 * @param end - The row before which the first piece may not end; it is as long as it was when it reaches so far.
 */
export function joinPieces(
  pieces: readonly GraphPiece[],
  end: number,
): readonly GraphPiece[] {
  const later = pieces.findIndex(({ firstRow }) => firstRow >= end);
  const count = later === -1 ? pieces.length : later;
  if (count < 2) {
    return pieces;
  }
  const first = pieces.slice(0, count).reduce((one, other) => {
    const begun = one.parents.length;
    return {
      ...one,
      commits: joined(Uint32Array, one.commits, other.commits),
      parents: joined(Uint32Array, one.parents, other.parents),
      // The last of them is where the parents of the next row begin.
      parentStarts: joined(
        Uint32Array,
        one.parentStarts.subarray(0, -1),
        other.parentStarts.map((start) => begun + start),
      ),
      flags: joined(Uint8Array, one.flags, other.flags),
      newIds: joined(Uint8Array, one.newIds, other.newIds),
    };
  });
  return [first, ...pieces.slice(count)];
}
