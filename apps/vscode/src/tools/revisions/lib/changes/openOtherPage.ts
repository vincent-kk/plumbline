import type { Uri } from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { ChangedFile } from '../../types/changedFile';
import type { PageRange, PageWay } from '../../types/filePage';
import type { Span } from './changeSides';
import { isWhole } from './cut/isWhole';
import { pageTitle } from './cut/pageTitle';
import { turnPage } from './cut/turnPage';
import { hasText } from './hasText';
import { openChanges } from './openChanges';
import { openInPlaceOf } from './openInPlaceOf';

/** A comparison of which some files are open. */
export interface CutComparison {
  /** The title of the tab with all files. */
  readonly title: string;
  readonly worktree: RepoWorktree;
  readonly span: Span;
  /** All files. */
  readonly files: readonly ChangedFile[];
  /** Those that are open. */
  readonly page: PageRange;
  /** Names the tab of others, by `cutName`. */
  readonly nameOf: (page: PageRange) => Uri;
}

/**
 * Opens the files before or after those that are open, in the place of their tab and from the first one on.
 * @param beforeOpening - Is waited for right before, and hears of how many.
 * @returns `opened`, `nothing` when none of them has a text to compare, or `stayed` when the tab could not be closed.
 */
export async function openOtherPage(
  { files, nameOf, page, span, title, worktree }: CutComparison,
  way: PageWay,
  beforeOpening?: (files: number) => Promise<void>,
): Promise<'nothing' | 'opened' | 'stayed'> {
  const other = turnPage(files, page.start, way);
  if (!other.files.some(hasText)) {
    return 'nothing';
  }
  await beforeOpening?.(other.files.length);
  const to = pageTitle(title, other);
  const isOpened = await openInPlaceOf(pageTitle(title, page), to, () =>
    openChanges(
      ...([to, worktree, span, other.files, undefined] as const),
      isWhole(other) ? undefined : nameOf(other),
    ),
  );
  return isOpened ? 'opened' : 'stayed';
}
