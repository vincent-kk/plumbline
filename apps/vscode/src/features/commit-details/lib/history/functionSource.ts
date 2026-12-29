import type * as vscode from 'vscode';
import { LINE_HISTORY_LIMIT } from '#vscode/tools/commit-facts';
import { contentBytes } from '@plumbline/core/tools/blame-engine';
import { cleanText, cutColumns } from '@plumbline/core/tools/safe-text';
import type {
  Blamed,
  BlamedDocument,
  FunctionLink,
} from '#vscode/features/blame';
import { SIDE_BAR } from '../../constants/presentation';
import type { HistorySource, NoHistory } from '../../types/history';
import type { SideBarDependencies } from '../../types/sideBarDependencies';

/**
 * Tells where the history of a function comes from (card `len-27`): from `HEAD` back, for the lines of the
 * function that are committed.
 * @param document - The document as it is now, whose text finds these lines in `HEAD`.
 * @param asked - Which function; its lines are read when the history is.
 * @param round - Differs each time a history is asked for, since the lines of a function change.
 */
export function functionSource(
  { history }: Pick<SideBarDependencies, 'history'>,
  { file, head }: BlamedDocument,
  document: vscode.TextDocument,
  asked: () => FunctionLink,
  round: number,
  { standInOf }: Pick<Blamed, 'standInOf'>,
): HistorySource | NoHistory {
  if (file === undefined || head === undefined) {
    return standInOf(document.uri.toString());
  }
  const { path, worktree } = file;
  const { functionNone: none, functionUnread: unread } = SIDE_BAR.history;
  // A language may give a name of any length.
  const about = cutColumns(
    cleanText(asked().name),
    SIDE_BAR.history.nameColumns,
  );
  return {
    kind: 'source',
    key: JSON.stringify([worktree.gitDir, head, round]),
    worktree,
    texts: { about, none, unread },
    restMs: 0,
    read: async (signal, onEntries) => {
      const { lastLine, line } = asked();
      const contents = contentBytes(document.getText(), document.encoding);
      if (contents === undefined) {
        return undefined;
      }
      const found = await history.readCommittedLines(
        worktree,
        { ...{ head, path, contents }, line: line + 1, lastLine: lastLine + 1 },
        signal,
      );
      if (!found.ok) {
        return undefined;
      }
      if (found.value === undefined) {
        // Every line is still to be committed.
        return { entries: [], truncated: false };
      }
      const listed = await history.readLines(
        worktree,
        { commit: head, ...found.value },
        LINE_HISTORY_LIMIT,
        { signal, onEntries },
      );
      return listed.ok ? listed.value : undefined;
    },
  };
}
