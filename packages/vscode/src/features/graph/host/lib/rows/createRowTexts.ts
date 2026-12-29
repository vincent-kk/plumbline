import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { LIMITS } from '../../constants/limits';
import type { HostMessage } from '../../types/hostMessage';
import type { HeldGraph } from '../graph/createHeldGraph';
import { rowTextOf } from '../texts/rowTextOf';

/** The rows on the screen, the last one among them. */
export interface VisibleRows {
  readonly graph: HeldGraph;
  readonly first: number;
  readonly last: number;
}

/**
 * Creates what tells the page the texts of the rows it shows, and of some before and after them. One read
 * runs at a time, and of those that are asked for meanwhile only the last is done: the others are off the
 * screen by then.
 * @returns A function that is called with the rows whenever they change.
 */
export function createRowTexts(
  commits: CommitInfoReader,
  worktree: RepoWorktree,
  post: (message: HostMessage) => void,
): (rows: VisibleRows) => void {
  let isRunning = false;
  let next: VisibleRows | undefined;
  const tell = async ({ graph, first, last }: VisibleRows) => {
    const from = Math.max(0, first - LIMITS.textMargin);
    const ids: Sha[] = [];
    for (let row = from; row <= last + LIMITS.textMargin; row++) {
      const held = graph.row(row);
      if (held === undefined) {
        break;
      }
      ids.push(held.commit);
    }
    const read = await commits.read(worktree, ids);
    if (!read.ok || ids.length === 0) {
      return;
    }
    const texts = ids.map((id) => {
      const info = read.value.get(id);
      const { authorName = '', authorTime = 0, summary = '' } = info ?? {};
      return rowTextOf({ author: authorName, authorTime, title: summary });
    });
    post({ kind: 'texts', graph: graph.count, first: from, texts });
  };
  const run = async () => {
    isRunning = true;
    while (next !== undefined) {
      const rows = next;
      next = undefined;
      await tell(rows);
    }
    isRunning = false;
  };
  return (rows) => {
    next = rows;
    if (!isRunning) {
      void run();
    }
  };
}
