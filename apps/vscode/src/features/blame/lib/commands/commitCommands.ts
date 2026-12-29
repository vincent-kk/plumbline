import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import {
  copyCommitId,
  openCommit,
  openCommitPage,
  openCommitPatch,
} from '#vscode/tools/commit-acts';
import { resolveCommit } from './resolveCommit';
import { tellNoCommit } from './tellNoCommit';

/**
 * Creates the commands on the commit of a link or of the cursor line, which say so when there is
 * none.
 * @param records - The open documents' records, by URI.
 */
export function commitCommands(
  deps: Pick<
    BlameDependencies,
    'commits' | 'history' | 'pullRequests' | 'showInGraph'
  >,
  records: ReadonlyMap<string, DocumentRecord>,
): {
  /** Opens the files it changed side by side. */
  open(args?: unknown): Promise<void>;
  /** Opens its header, stat and patch as a text. */
  openPatch(args?: unknown): Promise<void>;
  copyId(args?: unknown): Promise<void>;
  /** Opens the page of the commit in the browser, or tells that no repository is known. */
  openOnGithub(args?: unknown): Promise<void>;
  /** Goes to it in the branch graph. */
  showInGraph(args?: unknown): Promise<void>;
} {
  const find = (args: unknown) => {
    const found = resolveCommit(records, args);
    if (found === undefined) {
      tellNoCommit(records, args);
    }
    return found;
  };
  return {
    open: async (args) => {
      const found = find(args);
      if (found !== undefined) {
        await openCommit(deps, found);
      }
    },
    openPatch: async (args) => {
      const found = find(args);
      if (found !== undefined) {
        await openCommitPatch(found.worktree.gitDir, found.commit);
      }
    },
    copyId: async (args) => {
      const found = find(args);
      if (found !== undefined) {
        await copyCommitId(found.commit);
      }
    },
    openOnGithub: async (args) => {
      const found = find(args);
      if (found !== undefined) {
        await openCommitPage(deps, found.worktree, found.commit);
      }
    },
    showInGraph: async (args) => {
      const found = find(args);
      if (found !== undefined) {
        deps.showInGraph(found.worktree, found.commit);
      }
    },
  };
}
