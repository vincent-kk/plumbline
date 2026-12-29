import {
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import {
  EACH_PARENT,
  FOLLOW_RENAMES,
  FULL_OBJECT_IDS,
  NO_COMMIT_TEXT,
  RAW_CHANGES,
} from '#core/tools/blame-engine/constants/gitTexts';

/** The rename entry of `--raw -z` output, with the old path. */
const RENAMED = / R\d+\0([^\0]+)\0/;

/**
 * Finds the name a file had before `commit` gave it the name `path`, as blame does:
 * by comparing it with the files the commit deletes, a merge against each parent. It never fetches.
 * @returns The old path; `undefined` when the file is new there or git failed; or
 *   `data-not-fetched` when a blob to compare is missing.
 */
export async function readRenameSource(
  runner: GitRunner,
  wt: RepoWorktree,
  commit: Sha,
  path: Uint8Array,
  signal?: AbortSignal,
): Promise<Uint8Array | typeof GIT_ERROR.dataNotFetched | undefined> {
  const shown = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.log,
      FOLLOW_RENAMES,
      EACH_PARENT,
      GIT_OPTION.oneCommit,
      GIT_OPTION.detectMoves,
      RAW_CHANGES,
      FULL_OBJECT_IDS,
      GIT_OPTION.nulTerminated,
      NO_COMMIT_TEXT,
      commit,
      GIT_OPTION.beforePaths,
      Buffer.from(path).toString(),
    ],
    { background: true, signal },
  );
  if (!shown.ok) {
    return shown.error.kind === GIT_ERROR.dataNotFetched
      ? GIT_ERROR.dataNotFetched
      : undefined;
  }
  const source = RENAMED.exec(Buffer.from(shown.value).toString('latin1'))?.[1];
  return source === undefined
    ? undefined
    : Uint8Array.from(Buffer.from(source, 'latin1'));
}
