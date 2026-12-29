import {
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { BlameError } from '../../types/fileBlame';
import { asBlameError } from '../errors/asBlameError';

/** Makes `diff` print nothing and answer with its exit code. */
const QUIET = '--quiet';

/**
 * Ignores the lines that match `a^`, which no line does. Any `-I` makes `--quiet` answer
 * by content; without it a file whose time alone changed counts as different, because
 * `diff` may not refresh the index.
 */
const COMPARE_CONTENT = '-Ia^';

/**
 * Tells whether the saved file equals its version at `head` (card `bl-11`), with
 * `diff --quiet`: exit 0 is equal, exit 1 differs. An untracked file is equal, as
 * neither `head` nor the index holds it; its key lookup then finds no key. A version at
 * `head` that a partial clone lacks counts as different: the blame that follows then
 * defers or fetches.
 * @returns The answer, or why the file has no blame.
 */
export async function isSavedAsHead(
  runner: GitRunner,
  wt: RepoWorktree,
  file: Uint8Array,
  head: Sha,
  signal?: AbortSignal,
): Promise<Result<boolean, BlameError>> {
  const diff = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.diff,
      QUIET,
      COMPARE_CONTENT,
      GIT_OPTION.noRenames,
      GIT_OPTION.noExternalDiff,
      GIT_OPTION.noTextconv,
      head,
      GIT_OPTION.beforePaths,
      Buffer.from(file).toString(),
    ],
    { background: true, signal },
  );
  if (diff.ok) {
    return { ok: true, value: true };
  }
  const { error } = diff;
  return error.kind === GIT_ERROR.dataNotFetched || isNo(error)
    ? { ok: true, value: false }
    : { ok: false, error: asBlameError(error, wt.partialClone) };
}
