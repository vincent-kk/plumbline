import type {
  CommentJudge,
  ChangedFile,
} from '@plumbline/core/features/pull-request/diff';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** What a filter leaves. */
export interface LeftFiles {
  readonly files: readonly ChangedFile[];
  /** Those that are there because their comments could not be judged; the ones in other languages are not among them. */
  readonly unjudged: readonly ChangedFile[];
}

/**
 * Takes out the files that differ in comments alone. They are judged behind the file that the user opens meanwhile.
 * @param span - The commits whose diff the files are from.
 * @param signal - Once it ends the answers tell nothing any more.
 */
export async function leaveCommentOnly(
  { judgeAll }: Pick<CommentJudge, 'judgeAll'>,
  wt: RepoWorktree,
  span: Parameters<CommentJudge['judgeAll']>[1],
  files: readonly ChangedFile[],
  signal: AbortSignal,
): Promise<LeftFiles> {
  const verdicts = await judgeAll(wt, span, files, signal);
  const isHidden = (at: number) => {
    const verdict = verdicts[at];
    return verdict?.kind === 'judged' && verdict.isCommentsOnly;
  };
  return {
    files: files.filter((_, at) => !isHidden(at)),
    unjudged: files.filter((_, at) => {
      const verdict = verdicts[at];
      return verdict?.kind === 'not-judged' && verdict.why !== 'language';
    }),
  };
}
