import type {
  GraphPiece,
  GraphRefs,
} from '@plumbline/core/features/graph/data';
import type { HostMessage } from '#vscode/features/graph/host';
import type { RowPiece } from '../../types/placedRows';
import type { Commits } from './laneRows';
import { idOf, piecesOf } from './piecesOf';

/** References with `main` at a commit. */
export const refsAt = (commit: number): GraphRefs => ({
  head: { kind: 'branch', name: 'main', commit: idOf(commit) },
  branches: [
    {
      ...{ ref: 'refs/heads/main', name: 'main', commit: idOf(commit) },
      committedAt: 0,
    },
  ],
  ...{ remoteBranches: [], tags: [], stashes: [], unreadable: [] },
});

/** What the host tells of the references. */
export const heardRefs = (commit: number): HostMessage => ({
  ...{ kind: 'refs', refs: refsAt(commit), missing: [], remotes: [] },
});

/** Completes rows to what the data gives, whose arrays own their memory. */
export const asPiece = (
  { flags, newIds, ...numbers }: RowPiece,
  firstRow = 0,
): GraphPiece => ({
  ...{ firstRow, firstNewCommit: 0, idBytes: 20 },
  commits: Uint32Array.from(numbers.commits),
  parents: Uint32Array.from(numbers.parents),
  parentStarts: Uint32Array.from(numbers.parentStarts),
  flags: Uint8Array.from(flags),
  newIds: Uint8Array.from(newIds),
});

/** What the host tells of the rows of a graph, in pieces of these sizes. */
export function heardRows(
  graph: number,
  commits: Commits,
  sizes: readonly number[] = [],
): readonly HostMessage[] {
  let firstRow = 0;
  return piecesOf(commits, sizes).map((one) => {
    const piece = asPiece(one, firstRow);
    firstRow += one.commits.length;
    return { kind: 'rows', graph, piece };
  });
}

/** What the host tells of how far a graph is read. */
export const heardState = (
  graph: number,
  reading: 'reading' | 'whole',
): HostMessage => ({ kind: 'state', graph, state: { reading, rows: 0 } });
