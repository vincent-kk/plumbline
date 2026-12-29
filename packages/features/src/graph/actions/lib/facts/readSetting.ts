import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitRunner,
  type Worktree,
} from '@plumbline/tools/git';
import { valueOf } from './valueOf';

/** Reads every value of a setting, wherever the user keeps it; the last one counts. */
export async function readSetting(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  key: string,
  signal?: AbortSignal,
): Promise<readonly string[]> {
  const words = [GIT_OPTION.configGetAll, GIT_OPTION.nulTerminated, key];
  const args = [GIT_SUBCOMMAND.config, ...words];
  const read = await runner.run(wt, args, { background: true, signal });
  const isUnset = !read.ok && isNo(read.error);
  return isUnset
    ? []
    : Buffer.from(valueOf(read)).toString().split('\0').slice(0, -1);
}
