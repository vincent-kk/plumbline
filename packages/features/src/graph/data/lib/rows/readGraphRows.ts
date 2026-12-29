import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  OBJECT_ID,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '@plumbline/tools/git';
import { readCutCommits, type RepoWorktree } from '@plumbline/tools/repo';
import { ORDER_OPTION } from '../../constants/orderOptions';
import {
  FIRST_PIECE_ROWS,
  PIECE_ROWS,
  ROWS_AROUND_HEAD,
} from '../../constants/pieces';
import type { GraphPiece, GraphSelection } from '../../types/graphRows';
import { readEntries } from '../stream/readEntries';
import { createPieceBuilder } from './createPieceBuilder';
import { createRowReader } from './createRowReader';

/** Prints the parents beside each id, which a commit-graph can tell. */
const WITH_PARENTS = '--parents';

/**
 * Reads the rows of the graph in one background call and hands them on in pieces, a small one
 * first. At least one piece comes, unless the call fails; it is empty when there are no rows.
 * @param onPiece - Called with each piece, and not once `signal` was aborted.
 * @param options.reaching - A commit among the starts that the first piece has to have, with some rows below it.
 * @returns The failure of git, when there was one; pieces may have come before it.
 * @throws TypeError (as a rejection) when a start is not a full object id: git would take other
 *   words on its input as names, which are slow to look up, or as options.
 */
export async function readGraphRows(
  runner: GitRunner,
  wt: RepoWorktree,
  selection: GraphSelection,
  onPiece: (piece: GraphPiece) => void,
  {
    reaching,
    signal,
  }: { readonly signal?: AbortSignal; readonly reaching?: Sha } = {},
): Promise<Result<undefined, GitError>> {
  const { starts, order, firstParentOnly } = selection;
  if (!starts.every((start) => OBJECT_ID.test(start))) {
    throw new TypeError('a start is not a commit id');
  }
  const builder = createPieceBuilder();
  /** The rows after which a piece is sent; none is while the first one has not reached far enough. */
  let limit = reaching === undefined ? FIRST_PIECE_ROWS : Infinity;
  const send = () => {
    if (signal?.aborted !== true) {
      onPiece(builder.take());
      limit = PIECE_ROWS;
    }
  };
  if (starts.length === 0) {
    // Without a start git would refuse the call, or begin at HEAD.
    send();
    return { ok: true, value: undefined };
  }
  const rowOf = createRowReader(selection, await readCutCommits(wt));
  const call = {
    args: [
      GIT_SUBCOMMAND.revList,
      WITH_PARENTS,
      ORDER_OPTION[order],
      ...(firstParentOnly ? [GIT_OPTION.firstParent] : []),
      GIT_OPTION.stdin,
    ],
    stdin: Buffer.from(`${starts.join('\n')}\n`),
    signal,
    separator: '\n',
  };
  const take = (line: string) => {
    const row = rowOf(line);
    if (row !== undefined) {
      builder.add(row);
      if (row.commit === reaching && limit === Infinity) {
        limit = Math.max(FIRST_PIECE_ROWS, builder.size() + ROWS_AROUND_HEAD);
      }
    }
  };
  const sendWhenFull = () => builder.size() >= limit && send();
  const read = await readEntries(runner, wt, call, take, sendWhenFull);
  if (read.ok && builder.size() > 0) {
    send();
  }
  return read;
}
