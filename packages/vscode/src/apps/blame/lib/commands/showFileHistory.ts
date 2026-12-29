import * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import type { LocatedFile } from '@plumbline/core/tools/repo';
import {
  COMMIT_TEXT,
  shortId,
  HISTORY_LIMIT,
} from '#vscode/tools/commit-facts';
import { PRESENTATION } from '../../constants/presentation';
import type { BlameDependencies } from '../../types/blameDependencies';
import { escapeIcons } from '@plumbline/core/tools/safe-text';
import { authorAndTime } from '../format/authorAndTime';
import { openCommit } from '#vscode/tools/commit-acts';

/**
 * Lists the commits that changed a file from its document's `HEAD`, newest
 * first and through renames, and opens the chosen one as Open Commit does; a last item
 * says when there were more than `HISTORY_LIMIT`. It says so when there is none, or git could not read it.
 */
export async function showFileHistory(
  deps: Pick<BlameDependencies, 'commits' | 'history' | 'nowSeconds'>,
  { path, worktree }: LocatedFile,
  head: Sha,
): Promise<void> {
  const history = await deps.history.list(worktree, head, path, HISTORY_LIMIT);
  if (!history.ok || history.value.entries.length === 0) {
    const { historyUnread, statusItem } = PRESENTATION;
    void vscode.window.showInformationMessage(
      history.ok ? statusItem.noHistory : historyUnread,
    );
    return;
  }
  const now = deps.nowSeconds();
  const items: Array<
    vscode.QuickPickItem & { commit?: string; path?: string | undefined }
  > = history.value.entries.map((entry) => ({
    label: escapeIcons(entry.summary),
    description: authorAndTime(
      escapeIcons(entry.authorName),
      entry.authorTime,
      now,
    ),
    detail: shortId(entry.commit),
    commit: entry.commit,
    path: entry.path,
  }));
  if (history.value.truncated) {
    items.push({ label: COMMIT_TEXT.historyCut });
  }
  const picked = await vscode.window.showQuickPick(items, {
    placeHolder: PRESENTATION.historyPlaceholder,
  });
  if (picked?.commit !== undefined) {
    const { commit, path } = picked;
    const place = path === undefined ? undefined : { path };
    await openCommit(deps, { worktree, commit, place });
  }
}
