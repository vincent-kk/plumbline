import type * as vscode from 'vscode';
import { createCommitReads } from '#vscode/tools/commit-facts';
import { createBlame } from '../../lib/controller/createBlame';
import type { Blame } from '../../types/blame';
import type { BlameDependencies } from '../../types/blameDependencies';

/** What the features beside it give, and nothing here unless a test does. */
type Added = 'commitsBeside' | 'ownCommits' | 'userName';

/**
 * Makes a blame without the features that stand beside it. The reads of commits, which it shares in the extension, are its
 * own here, and are forgotten when it tells of a changed repository.
 */
export function createBlameAlone(
  given: Omit<BlameDependencies, Added | 'commitReads'> &
    Partial<Pick<BlameDependencies, Added>>,
): Blame {
  const commitReads = createCommitReads(given);
  const blame = createBlame({
    ...{ commitsBeside: () => [], ownCommits: () => [] },
    ...{ userName: async () => 'Ann (You)', ...given },
    commitReads,
  });
  const ending: vscode.Disposable[] = [
    blame.onChange((change) => {
      if (change.kind === 'repository') {
        commitReads.forget(change.worktree);
      }
    }),
    commitReads,
  ];
  return {
    ...blame,
    dispose: () => [blame, ...ending].forEach((one) => one.dispose()),
  };
}
