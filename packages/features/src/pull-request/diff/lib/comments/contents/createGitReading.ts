import type { GitRunner } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';

/** Reads what a call of git prints; nothing when it failed or was cancelled. */
export type ReadGit = (
  args: readonly string[],
  stdin?: Uint8Array,
) => Promise<Buffer | undefined>;

/** Creates it for one worktree, with the options that all calls of one reading share. */
export function createGitReading(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  options: { readonly signal: AbortSignal; readonly background: boolean },
): ReadGit {
  return async (args, stdin) => {
    const read = await runner.run(wt, args, { ...options, stdin });
    return read.ok ? Buffer.from(read.value) : undefined;
  };
}
