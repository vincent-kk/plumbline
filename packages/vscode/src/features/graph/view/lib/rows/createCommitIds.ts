import type { RowPiece } from '../../types/placedRows';

/** The ids of the commits by their numbers. */
export interface CommitIds {
  add(piece: Pick<RowPiece, 'newIds' | 'idBytes'>): void;
  /** The full id; empty for a number that no piece has named. */
  idOf(commit: number): string;
  numberOf(id: string): number | undefined;
}

const hexOf = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * Creates the ids. They stay as the bytes that came, since a hundred thousand texts would take
 * several times the room and only those of the rows in sight are read.
 */
export function createCommitIds(): CommitIds {
  const pieces: { first: number; idBytes: number; bytes: Uint8Array }[] = [];
  let count = 0;
  return {
    add: ({ idBytes, newIds: bytes }) => {
      pieces.push({ first: count, idBytes, bytes });
      count += bytes.length / idBytes;
    },
    idOf: (commit) => {
      const piece = pieces.findLast(({ first }) => first <= commit);
      if (piece === undefined) {
        return '';
      }
      const { bytes, first, idBytes } = piece;
      const at = (commit - first) * idBytes;
      return hexOf(bytes.subarray(at, at + idBytes));
    },
    numberOf: (id) => {
      const wanted = Uint8Array.from(id.match(/../g) ?? [], (pair) =>
        parseInt(pair, 16),
      );
      for (const { bytes, first, idBytes } of pieces) {
        for (let at = 0; at < bytes.length; at += idBytes) {
          if (wanted.every((byte, place) => bytes[at + place] === byte)) {
            return wanted.length === idBytes ? first + at / idBytes : undefined;
          }
        }
      }
      return undefined;
    },
  };
}
