import * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { POLICY } from '../../constants/policy';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import { lineCommit } from '../rules/lineCommit';
import { visibleLines } from '../documents/utils/visibleLines';
import { commitsOnLines } from '../rules/commitsOnLines';
import { shownTable } from '../rules/shownTable';

/** Keeps the lookups on the commits the user sees. */
export interface PullWatch extends vscode.Disposable {
  /** Call it after anything that may change them; it acts once the calls pause. */
  update(): void;
  /**
   * Has the commit of a hover looked up, whichever line it is on, once no other hover followed for
   * a moment. It stays watched until another hover or until its document is hidden.
   */
  hover(uri: string, wt: RepoWorktree, commit: Sha): void;
}

/** Names the watch over the commit of the hover to the tracer. */
const HOVER_VIEW = 'plumbline.hover';

/** The commits of an editor's visible lines. */
const commitsShown = (editor: vscode.TextEditor, record: DocumentRecord) => {
  const table = shownTable(record, editor.document.isDirty);
  return table === undefined ? [] : commitsOnLines(table, visibleLines(editor));
};

/** The commit of an editor's cursor line. */
const cursorCommit = (editor: vscode.TextEditor, record: DocumentRecord) => {
  const table = shownTable(record, editor.document.isDirty);
  return table && lineCommit(table, editor.selection.active.line + 1);
};

/**
 * Tells the tracer which commits each shown document shows a number of; nothing off the screen
 * is looked up ahead (card `prt-7`).
 * @param records - The open documents' records, by URI.
 * @param commitsBeside - Gives the commits that something else shows on lines of a document.
 * @param answersEveryLine - Tells whether whole-file blame is on, with which a hover on
 *   any line is answered.
 */
export function createPullWatch(
  { pullRequests }: Pick<BlameDependencies, 'pullRequests'>,
  records: ReadonlyMap<string, DocumentRecord>,
  commitsBeside: BlameDependencies['commitsBeside'],
  answersEveryLine: () => boolean,
): PullWatch {
  let watched: readonly string[] = [];
  let hovered: string | undefined;
  let hoverTimer: NodeJS.Timeout | undefined;
  let timer: NodeJS.Timeout | undefined;
  const tell = () => {
    const shown = new Map<
      string,
      {
        wt: RepoWorktree;
        commits: Sha[];
        knownOnly: Sha[];
      }
    >();
    for (const editor of vscode.window.visibleTextEditors) {
      const uri = editor.document.uri.toString();
      const record = records.get(uri);
      if (record?.file !== undefined) {
        const cursor = cursorCommit(editor, record);
        const known = shown.get(uri);
        shown.set(uri, {
          wt: record.file.worktree,
          commits: [
            ...(known?.commits ?? []),
            ...commitsBeside(uri, visibleLines(editor)),
            ...(cursor === undefined ? [] : [cursor]),
          ],
          knownOnly: [
            ...(known?.knownOnly ?? []),
            ...(answersEveryLine() ? commitsShown(editor, record) : []),
          ],
        });
      }
    }
    // First what is shown now, so that a lookup both documents want goes on.
    shown.forEach(({ wt, commits, knownOnly }, uri) =>
      pullRequests.watch(uri, wt, commits, { knownOnly, showsAuthors: true }),
    );
    if (hovered !== undefined && !shown.has(hovered)) {
      hovered = undefined;
      pullRequests.unwatch(HOVER_VIEW);
    }
    watched.filter((uri) => !shown.has(uri)).forEach(pullRequests.unwatch);
    watched = [...shown.keys()];
  };
  return {
    update: () => {
      clearTimeout(timer);
      timer = setTimeout(tell, POLICY.pullWatchDelayMs);
    },
    hover: (uri, wt, commit) => {
      hovered = uri;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        const isShown = vscode.window.visibleTextEditors.some(
          ({ document }) => document.uri.toString() === uri,
        );
        if (isShown) {
          pullRequests.watch(HOVER_VIEW, wt, [commit]);
        }
      }, POLICY.pullWatchDelayMs);
    },
    dispose: () => {
      clearTimeout(timer);
      clearTimeout(hoverTimer);
    },
  };
}
