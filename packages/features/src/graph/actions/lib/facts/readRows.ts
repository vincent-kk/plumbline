import type { GitRunner, Worktree } from '@plumbline/tools/git';
import { valueOf } from './valueOf';

/** Runs a background read and gives its lines, each as its words. */
export async function readRows(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  args: readonly string[],
  signal?: AbortSignal,
): Promise<string[][]> {
  const read = await runner.run(wt, args, { background: true, signal });
  return Buffer.from(valueOf(read))
    .toString()
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.split(/\s+/));
}
