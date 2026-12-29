import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import type { HeadMove } from '../../types/headMove';

/** Lists the changed paths instead of their patches. */
const NAME_ONLY = '--name-only';

/** An empty commit format, so `log` prints only the paths. */
const EMPTY_FORMAT = '--format=';

/** Lists a merge's changes against each parent, whatever `log.diffMerges` says. */
const SEPARATE_MERGE_DIFFS = '--diff-merges=separate';

/** The NUL-separated paths of a `-z` listing, as hexadecimal keys of their bytes. */
const pathKeys = (output: Uint8Array) => {
  const bytes = Buffer.from(output);
  const keys: string[] = [];
  for (
    let start = 0, end = bytes.indexOf(0);
    end !== -1;
    start = end + 1, end = bytes.indexOf(0, start)
  ) {
    keys.push(bytes.subarray(start, end).toString('hex'));
  }
  return keys.filter((key) => key !== '');
};

/**
 * Lists the paths a first-parent move from `from` to `to` may have changed: those of
 * `diff <from> <to>` and of `log <from>...<to>` with separate merge diffs (card `km-2`).
 * `--no-relative` and `--diff-merges=separate` stop `diff.relative` and
 * `log.diffMerges` settings from changing the lists.
 * @returns The paths as hexadecimal keys of their bytes, or the first failure.
 */
export async function listChangedPaths(
  runner: GitRunner,
  wt: Worktree,
  { from, to }: HeadMove,
  signal?: AbortSignal,
): Promise<Result<Set<string>, GitError>> {
  const common = [
    NAME_ONLY,
    GIT_OPTION.nulTerminated,
    GIT_OPTION.noRelative,
    GIT_OPTION.noRenames,
    GIT_OPTION.noExternalDiff,
  ];
  const diff = await runner.run(
    wt,
    [GIT_SUBCOMMAND.diff, ...common, from, to],
    {
      background: true,
      signal,
    },
  );
  if (!diff.ok) {
    return diff;
  }
  const log = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.log,
      EMPTY_FORMAT,
      ...common,
      SEPARATE_MERGE_DIFFS,
      GIT_OPTION.noShowSignature,
      `${from}...${to}`,
    ],
    { background: true, signal },
  );
  if (!log.ok) {
    return log;
  }
  return {
    ok: true,
    value: new Set([...pathKeys(diff.value), ...pathKeys(log.value)]),
  };
}
