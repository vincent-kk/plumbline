import {
  GIT_SUBCOMMAND,
  readBatch,
  type GitRunner,
  type Sha,
  type Worktree,
} from '@plumbline/tools/git';
import { valueOf } from '../facts/valueOf';

const BATCH = '--batch';

/**
 * Reads objects byte for byte in one call.
 * @returns Their contents in the order of the ids.
 * @throws TypeError when one of them is missing or of another type.
 */
export async function readObjects(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  type: 'blob' | 'commit',
  ids: readonly Sha[],
  signal?: AbortSignal,
): Promise<readonly Buffer[]> {
  if (ids.length === 0) {
    return [];
  }
  const stdin = Buffer.from(`${ids.join('\n')}\n`);
  const options = { background: true, stdin, signal };
  const args = [GIT_SUBCOMMAND.catFile, BATCH];
  const read = [...readBatch(valueOf(await runner.run(wt, args, options)))];
  const isAsked = ({ id, type: found }: (typeof read)[number], at: number) =>
    id === ids[at] && found === type;
  if (read.length !== ids.length || !read.every(isAsked)) {
    throw new TypeError('not the objects that were asked for');
  }
  return read.map(({ content }) => content);
}
