import { GIT_SUBCOMMAND, type GitRunner, type Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';

/** How far a branch is from the one it follows, in commits. */
export interface Distance {
  readonly ahead: number;
  readonly behind: number;
}

/** Counts both sides of `a...b` apart. */
export const COUNT_SIDES = ['--left-right', '--count'];

/**
 * Counts the commits that only one of two has.
 * @param commit - The end of the branch.
 * @param upstream - The whole name of what it follows; git finds that at once, unlike a short one.
 * @returns Nothing when that is not there or its history cannot be read.
 */
export async function readDistance(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  commit: Sha,
  upstream: string,
  signal?: AbortSignal,
): Promise<Distance | undefined> {
  const sides = `${commit}...${upstream}`;
  const args = [GIT_SUBCOMMAND.revList, ...COUNT_SIDES, sides, '--'];
  const read = await runner.run(wt, args, { background: true, signal });
  if (!read.ok) {
    return undefined;
  }
  const [ahead, behind] = Buffer.from(read.value).toString().split(/\s/);
  return { ahead: Number(ahead), behind: Number(behind) };
}
