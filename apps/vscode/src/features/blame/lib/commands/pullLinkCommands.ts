import * as vscode from 'vscode';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts';
import { PRESENTATION } from '../../constants/presentation';
import { PULL_TEXT } from '#vscode/tools/pull-words';
import { resolveTarget } from './resolveTarget';
import { whyNoCommit } from './whyNoCommit';

/** The pull request of a line. */
export interface LinePull {
  readonly worktree: RepoWorktree;
  /** The address of its page. */
  readonly url: string;
}

/** Tells whether what was pressed named the commit: a card, which says itself where a clone ends, or a lens, which has no number there. */
const namesCommit = (args: unknown) =>
  typeof args === 'object' && args !== null && 'commit' in args;

/**
 * Creates the commands on the pull request of a link's line or the cursor line. Without
 * a known link they say so, or why the commit of the line is not known. At the end of a shallow clone they say that the line can be
 * older, unless what was pressed names the commit.
 * @param records - The open documents' records, by URI.
 */
export function pullLinkCommands(
  { pullRequests }: Pick<BlameDependencies, 'pullRequests'>,
  records: ReadonlyMap<string, DocumentRecord>,
): {
  /** Opens the page in the browser; the state of an open one is asked for again. */
  open(args?: unknown): Promise<void>;
  copy(args?: unknown): Promise<void>;
  /** Gives the pull request, for the reviewer. */
  find(args?: unknown): LinePull | undefined;
} {
  const { cloneEnd, copied, noLink } = PRESENTATION.pullLink;
  const find = (args: unknown) => {
    const target = resolveTarget(records, args);
    const commit = target?.group?.commit;
    if (target !== undefined && commit !== undefined) {
      const { worktree } = target.record.file;
      const trace = pullRequests.get(worktree, commit);
      if (trace?.url !== undefined) {
        if (!namesCommit(args) && target.record.cut?.has(commit)) {
          void vscode.window.showInformationMessage(cloneEnd);
        }
        return { worktree, commit, trace, url: trace.url };
      }
    }
    void vscode.window.showInformationMessage(
      target !== undefined && commit === undefined
        ? whyNoCommit(target, target.record)
        : noLink,
    );
    return undefined;
  };
  return {
    find,
    open: async (args) => {
      const found = find(args);
      if (found !== undefined) {
        await vscode.env.openExternal(vscode.Uri.parse(found.url, true));
        pullRequests.reopened(found.worktree, found.commit);
      }
    },
    copy: async (args) => {
      const found = find(args);
      if (found !== undefined) {
        await vscode.env.clipboard.writeText(found.url);
        vscode.window.setStatusBarMessage(
          `${copied} ${PULL_TEXT.label}${found.trace.number}`,
          COMMIT_ACTS.copiedMs,
        );
      }
    },
  };
}
