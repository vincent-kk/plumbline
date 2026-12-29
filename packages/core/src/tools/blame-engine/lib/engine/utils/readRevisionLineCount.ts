import {
  GIT_SUBCOMMAND,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLOB_OBJECT_TYPE } from '#core/tools/blame-engine/constants/gitTexts';
import type { BlameError } from '#core/tools/blame-engine/types/fileBlame';
import { countLines } from '../../parse/countLines';
import { asBlameError } from '../../errors/asBlameError';

/**
 * Counts the lines of `name` at `revision` (`cat-file blob`), which the strict check
 * of a blame needs; a last line without LF counts.
 * @param lazyFetch - Lets the call fetch what a partial clone lacks, for a user's
 *   request; otherwise it is a background call.
 * @returns The line count, or the blame error the git failure stands for.
 */
export async function readRevisionLineCount(
  runner: GitRunner,
  wt: RepoWorktree,
  revision: Sha,
  name: string,
  { signal, lazyFetch = false }: { signal?: AbortSignal; lazyFetch?: boolean },
): Promise<Result<number, BlameError>> {
  const blob = await runner.run(
    wt,
    [GIT_SUBCOMMAND.catFile, BLOB_OBJECT_TYPE, `${revision}:${name}`],
    { background: !lazyFetch, signal },
  );
  return blob.ok
    ? { ok: true, value: countLines(blob.value) }
    : { ok: false, error: asBlameError(blob.error, wt.partialClone) };
}
