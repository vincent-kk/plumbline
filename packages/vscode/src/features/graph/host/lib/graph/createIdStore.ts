import type { GraphPiece } from '@plumbline/core/features/graph/data';
import type { Sha } from '@plumbline/core/tools/git';

/** The ids of the commits of one graph, by the numbers that its pieces give them. */
export interface IdStore {
  add(piece: GraphPiece): void;
  /** Gives the id of a commit that a piece gave a number. */
  idOf(commit: number): Sha | undefined;
  /** Gives the numbers of all commits whose id begins so. */
  numbersFrom(beginning: string): readonly number[];
  /** Gives the numbers of those of some commits that have one. */
  numbersOf(ids: readonly Sha[]): ReadonlyMap<Sha, number>;
}

/** The bytes of an id that are compared first. */
const HEAD_BYTES = 4;

/**
 * Creates the store. It keeps the bytes as they came: a map from each id would take ten times as much
 * for a hundred thousand commits, and all of them are gone through in a millisecond.
 */
export function createIdStore(): IdStore {
  const parts: { readonly first: number; readonly bytes: Buffer }[] = [];
  let size = 20;
  return {
    add: ({ firstNewCommit: first, idBytes, newIds }) => {
      size = idBytes;
      parts.push({
        first,
        bytes: Buffer.from(newIds.buffer, newIds.byteOffset, newIds.length),
      });
    },
    idOf: (commit) => {
      const part = parts.findLast(({ first }) => first <= commit);
      const at = (commit - (part?.first ?? 0)) * size;
      return part?.bytes.toString('hex', at, at + size);
    },
    numbersFrom: (beginning) => {
      const whole = Buffer.from(beginning, 'hex');
      const isHalf = beginning.length % 2 === 1;
      const half = isHalf ? parseInt(beginning.slice(-1), 16) : 0;
      const found: number[] = [];
      for (const { first, bytes } of parts) {
        for (let at = 0; at < bytes.length; at += size) {
          const end = at + whole.length;
          const isAlike =
            whole.compare(bytes, at, end) === 0 &&
            (!isHalf || (bytes[end] ?? 0) >> 4 === half);
          if (isAlike) {
            found.push(first + at / size);
          }
        }
      }
      return found;
    },
    numbersOf: (ids) => {
      const byHead = new Map<number, Sha[]>();
      for (const id of new Set(ids)) {
        const head = parseInt(id.slice(0, 2 * HEAD_BYTES), 16);
        byHead.set(head, [...(byHead.get(head) ?? []), id]);
      }
      const found = new Map<Sha, number>();
      for (const { first, bytes } of parts) {
        for (let at = 0; at < bytes.length; at += size) {
          const alike = byHead.get(bytes.readUInt32BE(at));
          const id = alike && bytes.toString('hex', at, at + size);
          if (id !== undefined && alike?.includes(id)) {
            found.set(id, first + at / size);
          }
        }
      }
      return found;
    },
  };
}
