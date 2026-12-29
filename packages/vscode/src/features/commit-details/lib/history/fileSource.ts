import { HISTORY_LIMIT } from '#vscode/tools/commit-facts';
import type { Blamed, CursorLine } from '#vscode/features/blame';
import { SIDE_BAR } from '../../constants/presentation';
import type { HistorySource, NoHistory } from '../../types/history';
import type { SideBarDependencies } from '../../types/sideBarDependencies';

/** Tells where the history of the file under the cursor comes from: from its `HEAD` back. */
export function fileSource(
  { history }: Pick<SideBarDependencies, 'history'>,
  cursor: CursorLine | undefined,
  { standInOf }: Pick<Blamed, 'standInOf'>,
): HistorySource | NoHistory {
  if (cursor === undefined) {
    return { kind: 'note', text: SIDE_BAR.panel.empty };
  }
  const { file, head, uri } = cursor;
  if (head === undefined) {
    return standInOf(uri);
  }
  const { path, worktree } = file;
  const list = async (options: {
    background?: boolean;
    signal: AbortSignal;
  }) => {
    const listed = await history.list(
      worktree,
      head,
      path,
      HISTORY_LIMIT,
      options,
    );
    return listed.ok ? listed.value : undefined;
  };
  return {
    kind: 'source',
    key: JSON.stringify([
      worktree.gitDir,
      head,
      Buffer.from(path).toString('hex'),
    ]),
    worktree,
    restMs: 0,
    read: (signal) => list({ background: true, signal }),
    fetch: (signal) => list({ signal }),
  };
}
