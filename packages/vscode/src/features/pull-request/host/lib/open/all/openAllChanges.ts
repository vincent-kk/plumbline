import { shortId } from '#vscode/tools/commit-facts';
import { cleanText } from '@plumbline/core/tools/safe-text';
import {
  isWhole,
  openChanges,
  pageAround,
  pageTitle,
} from '#vscode/tools/revisions';
import { REVIEW_TEXT } from '#vscode/features/pull-request/host/constants/presentation';
import type { OpenState } from '#vscode/features/pull-request/host/types/review';
import { cutReviewUri } from './cutReviewUri';

/**
 * Opens the visible files of all changes, or of the commit that is picked, in one editor. When they are too many it opens those
 * around the last file that was pressed, says in the title which, and gives the tab a button for those before and one for those after.
 * @param last - The path of that file.
 * @param onOpen - Hears before it opens with the title that its tab has with all files, and how many it opens.
 * @returns Whether it was opened; not when no file has a text.
 */
export async function openAllChanges(
  { commits = [], judged, number, opened, place }: OpenState,
  last: string | undefined,
  onOpen: (title: string, files: number) => Promise<void>,
): Promise<boolean> {
  if (judged === undefined) {
    return false;
  }
  const { applied, comparison, visible } = judged;
  const { base, head, of } = comparison;
  const { worktree } = place;
  const commit = commits.find(({ id }) => id === of);
  const title =
    of === ''
      ? `${REVIEW_TEXT.number}${number} ${cleanText(opened?.facts.title ?? '')}`
      : `${shortId(of)} ${cleanText(commit?.title ?? '')}`;
  const page = pageAround(visible, last);
  const { files } = page;
  await onOpen(title, files.length);
  if (isWhole(page)) {
    return openChanges(title, worktree, comparison, visible);
  }
  const isThere = files.some(({ path }) => path === last);
  return openChanges(
    ...([pageTitle(title, page), worktree, comparison, files] as const),
    last !== undefined && isThere ? { path: last } : undefined,
    cutReviewUri({
      ...{ root: worktree.root, base, head, title, page },
      filters: [...applied.keys()],
    }),
  );
}
