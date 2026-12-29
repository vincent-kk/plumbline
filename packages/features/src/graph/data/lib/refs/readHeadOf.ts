import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
} from '@plumbline/tools/git';
import { readHead, type RepoWorktree } from '@plumbline/tools/repo';
import { HEAD_REF, REF_FOLDER } from '../../constants/refFolders';
import type { GraphHead, GraphLocalBranch } from '../../types/graphRefs';
import { readStatus } from '../changes/readStatus';

/** Asks for the whole name of what a reference leads to, whether or not its commit is there. */
const WHOLE_NAME = '--symbolic-full-name';

/** Gives the reference the file of `HEAD` names, or nothing. */
const fileOf = async (gitDir: string): Promise<string> => {
  const file = path.join(gitDir, HEAD_REF);
  const text = await fs.readFile(file, 'utf8').catch(() => '');
  return text.trim().replace(/^ref: /, '');
};

/**
 * Tells what `HEAD` is.
 * @param current - The branch the worktree is on, when it has a commit; nothing is asked then.
 * @param unreadable - The references that could not be read; a branch among them has no commit.
 * @returns It, and whether it is on no branch and its commit is missing.
 */
export async function readHeadOf(
  runner: GitRunner,
  wt: RepoWorktree,
  current: GraphLocalBranch | undefined,
  unreadable: readonly string[],
  signal?: AbortSignal,
): Promise<
  Result<{ readonly head: GraphHead; readonly isLost: boolean }, GitError>
> {
  const told = (head: GraphHead, isLost = false) =>
    ({ ok: true, value: { head, isLost } }) as const;
  /** Gives what git says of `HEAD` when asked for nothing that needs its commit. */
  const ask = async (...options: string[]) => {
    const args = [GIT_SUBCOMMAND.revParse, ...options, HEAD_REF];
    const read = await runner.run(wt, args, { background: true, signal });
    return read.ok ? Buffer.from(read.value).toString().trim() : undefined;
  };
  if (current !== undefined) {
    const { name, commit } = current;
    return told({ kind: 'branch', name, commit });
  }
  if (unreadable.length > 0) {
    // git tells it unless the branch has no id at all; a table always has one.
    const ref = (await ask(WHOLE_NAME)) ?? (await fileOf(wt.gitDir));
    if (unreadable.includes(ref)) {
      const name = ref.slice(REF_FOLDER.branches.length);
      return told({ kind: 'unborn', name });
    }
  }
  const head = await readHead(runner, wt, signal);
  if (!head.ok) {
    return head;
  }
  if (head.value !== undefined) {
    return told({ kind: 'detached', commit: head.value });
  }
  // git gives the id of a commit that is missing, and none for a branch without a commit.
  const lost = await ask(GIT_OPTION.verify, GIT_OPTION.verifyQuietly);
  if (lost !== undefined) {
    return told({ kind: 'detached', commit: lost }, true);
  }
  const status = await readStatus(runner, wt, signal);
  return status.ok
    ? told({ kind: 'unborn', name: status.value.branch })
    : status;
}
