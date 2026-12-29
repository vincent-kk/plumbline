import {
  GIT_DIFF_FORM,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLOB_OBJECT_TYPE } from '../../constants/gitTexts';
import { isUncommitted } from '../../lib/isUncommitted';
import { LINE_DIFF_OPTIONS } from '../constants/lineDiff';
import type { LineDiff, LineOrigin, ReadOptions } from '../types/history';
import { assertCommitId } from './utils/assertCommitId';
import { assertLineNumber } from './utils/assertLineNumber';
import { lineOfContent } from './utils/lineOfContent';
import { parseLineDiff } from './utils/parseLineDiff';

/** Names a content by its commit, checked, and its path there. */
const contentName = (commit: Sha, path: Uint8Array) => {
  assertCommitId(commit);
  return `${commit}:${Buffer.from(path).toString('utf8')}`;
};

/**
 * Reads what a line was before and after the commit blame gives it to, or after it in the file on the disk when it is not
 * committed.
 * @returns The line; `undefined` when no change of the commit holds it. Or the git failure, also
 *   when a partial clone lacks what `mayFetch` would have brought.
 * @throws TypeError (as a rejection) when a commit is no full commit id or the line is no line
 *   number.
 */
export async function readLineDiff(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  { commit, path, line, previous }: LineOrigin,
  { signal, mayFetch = false }: ReadOptions = {},
): Promise<Result<LineDiff | undefined, GitError>> {
  assertLineNumber(line);
  const after = contentName(commit, path);
  const before = previous && contentName(previous.commit, previous.path);
  const output = await runner.run(
    wt,
    before === undefined
      ? [GIT_SUBCOMMAND.catFile, BLOB_OBJECT_TYPE, after]
      : [
          GIT_SUBCOMMAND.diff,
          ...GIT_DIFF_FORM,
          ...LINE_DIFF_OPTIONS,
          before,
          ...(isUncommitted(commit)
            ? [GIT_OPTION.beforePaths, Buffer.from(path).toString('utf8')]
            : [after, GIT_OPTION.beforePaths]),
        ],
    { signal, background: !mayFetch },
  );
  if (!output.ok) {
    return output;
  }
  if (before !== undefined) {
    return { ok: true, value: parseLineDiff(output.value, line) };
  }
  const added = lineOfContent(output.value, line);
  return { ok: true, value: added === undefined ? undefined : { added } };
}
