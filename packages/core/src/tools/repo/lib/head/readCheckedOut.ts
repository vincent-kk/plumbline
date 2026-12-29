import {
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import type { CheckedOut } from '../../types/checkedOut';
import { readHead } from './readHead';

const BRANCHES = 'refs/heads/';
/** What git prints before the branch of the worktree that asks. */
const HERE = '*';
/** The mark, the whole name and what it follows, with a NUL between them; no name has one or a line end. */
const FORMAT = '--format=%(HEAD)%00%(refname)%00%(upstream)';

/**
 * Reads what a worktree has checked out, in background calls. The time it takes grows with the number of local branches.
 * @returns `undefined` on a branch without a commit, or the failure.
 */
export async function readCheckedOut(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<CheckedOut | undefined, GitError>> {
  const args = [GIT_SUBCOMMAND.forEachRef, FORMAT, BRANCHES];
  const listed = await runner.run(wt, args, { background: true, signal });
  if (!listed.ok) {
    return listed;
  }
  const [row] = Buffer.from(listed.value)
    .toString()
    .split('\n')
    .map((line) => line.split('\0'))
    .filter(([mark]) => mark === HERE);
  if (row !== undefined) {
    const [, branch = '', follows = ''] = row;
    const name = branch.slice(BRANCHES.length);
    const value = {
      kind: 'branch',
      name,
      ...(follows && { follows }),
    } as const;
    return { ok: true, value };
  }
  const head = await readHead(runner, wt, signal);
  if (!head.ok) {
    return head;
  }
  const { value: id } = head;
  return { ok: true, value: id === undefined ? id : { kind: 'commit', id } };
}
