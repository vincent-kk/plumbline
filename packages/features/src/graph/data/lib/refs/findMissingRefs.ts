import {
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
} from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { DRAWN_REFS } from '../../constants/refFolders';

/** Asks nothing that git has to open the object for, so that it answers for every reference. */
const NAMES_AND_IDS = '--format=%(refname) %(objectname)';
/** Prints one line for each object, without its contents. */
const CHECK = '--batch-check=found';
/** What a tag leads to in the end, or the object itself. */
const PEELED = '^{}';
const FOUND = 'found';

/**
 * Finds the references whose object, or the one their tag leads to, is not in the repository, in
 * two background calls.
 */
export async function findMissingRefs(
  runner: GitRunner,
  wt: RepoWorktree,
  signal?: AbortSignal,
): Promise<Result<readonly string[], GitError>> {
  const options = { background: true, signal };
  const list = [GIT_SUBCOMMAND.forEachRef, NAMES_AND_IDS, ...DRAWN_REFS];
  const listed = await runner.run(wt, list, options);
  if (!listed.ok) {
    return listed;
  }
  const rows = Buffer.from(listed.value).toString().split('\n').slice(0, -1);
  const asked = rows.map((row) => `${row.split(' ')[1]}${PEELED}\n`).join('');
  const checked = await runner.run(wt, [GIT_SUBCOMMAND.catFile, CHECK], {
    ...{ ...options, stdin: Buffer.from(asked) },
  });
  if (!checked.ok) {
    return checked;
  }
  const answers = Buffer.from(checked.value).toString().split('\n');
  const missing = rows.filter((_, at) => answers[at] !== FOUND);
  return { ok: true, value: missing.map((row) => row.split(' ')[0] ?? '') };
}
