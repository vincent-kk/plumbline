import { cleanText } from '@plumbline/core/tools/safe-text';
import { openOtherPage, type PageWay } from '#vscode/tools/revisions';
import { REVIEW_TEXT } from '#vscode/features/pull-request/host/constants/presentation';
import type { ReviewDependencies } from '#vscode/features/pull-request/host/types/reviewDependencies';
import { attempt } from '../../state/attempt';
import { judgeFilters } from '../../state/judgeFilters';
import { tellUser } from '../../tellUser';
import { cutReviewUri, readCutReview } from './cutReviewUri';

/** What it reads with. */
type Needs = Pick<
  ReviewDependencies,
  | 'changesBetween'
  | 'comments'
  | 'commitFiles'
  | 'filters'
  | 'nowSeconds'
  | 'visibleFiles'
  | 'worktreeAt'
>;

/**
 * Opens the files before or after those of a tab that has only some, in its place, by what its address says alone: the window may have been
 * opened anew since. The filters that were on hide what they hide now.
 * @param asked - The address of the tab, which VS Code gives with a press of a button there. Nothing is done for another one.
 * @param beforeOpening - Is waited for right before the files are opened, and hears of how many.
 * @returns Whether they were opened.
 */
export async function openOtherFiles(
  deps: Needs,
  way: PageWay,
  asked: unknown,
  beforeOpening?: (files: number) => Promise<void>,
): Promise<boolean> {
  const cut = readCutReview(asked);
  if (cut === undefined) {
    return false;
  }
  const { base, head, page, root, title } = cut;
  const { signal } = new AbortController();
  const worktree = await deps.worktreeAt(root);
  const read =
    worktree &&
    (await attempt(async () => {
      if (base !== undefined) {
        return deps.changesBetween(worktree, { base, head }, signal);
      }
      const all = await deps.commitFiles(worktree, head, signal);
      return all.ok ? { ok: true, value: all.value.files } : all;
    }));
  if (worktree === undefined || !read?.ok) {
    tellUser(REVIEW_TEXT.cut.missing);
    return false;
  }
  const comparison = { of: '', head, files: read.value, ...(base && { base }) };
  const judged = await judgeFilters(
    ...([deps, { worktree, repository: { host: '' } }, comparison] as const),
    ...([new Set(cut.filters), signal] as const),
  );
  const { visible = read.value } = judged ?? {};
  const end = await openOtherPage(
    {
      ...{ title: cleanText(title), worktree, span: comparison, page },
      files: visible,
      nameOf: (other) => cutReviewUri({ ...cut, page: other }),
    },
    ...([way, beforeOpening] as const),
  );
  if (end === 'nothing') {
    tellUser(REVIEW_TEXT.cut.nothing);
  }
  return end === 'opened';
}
