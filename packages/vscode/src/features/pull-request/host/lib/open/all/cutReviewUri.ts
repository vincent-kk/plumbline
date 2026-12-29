import type * as vscode from 'vscode';
import { OBJECT_ID, type Sha } from '@plumbline/core/tools/git';
import { cutName, type PageRange, readCutName } from '#vscode/tools/revisions';
import { CUT_REVIEW_SCHEME } from '#vscode/features/pull-request/host/constants/views';

/** The changes of a pull request, or of one of its commits, of which only some files are open. */
export interface CutReview {
  /** The top folder of a worktree that knows both commits. */
  readonly root: string;
  /** Missing when nothing was before `head`. */
  readonly base?: Sha | undefined;
  readonly head: Sha;
  /** The title of the tab with all files. */
  readonly title: string;
  /** The names of the filters that were on. */
  readonly filters: readonly string[];
  /** Which files are open. */
  readonly page: PageRange;
}

/** Names a comparison that lacks files of a pull request. */
export const cutReviewUri = ({ page, ...told }: CutReview): vscode.Uri =>
  cutName(CUT_REVIEW_SCHEME, told, page);

/**
 * Reads such a name, refusing anything this module did not write: it reaches git as a folder and two commit ids.
 * @param asked - What VS Code gives with a press of a button of a tab.
 * @returns `undefined` for another address, and for a wrong folder, commit, title, filter or page.
 */
export function readCutReview(asked: unknown): CutReview | undefined {
  const cut = readCutName(CUT_REVIEW_SCHEME, asked);
  const { base, filters, head, root, title } = { ...cut?.told };
  if (
    cut === undefined ||
    typeof root !== 'string' ||
    root === '' ||
    root.includes('\0') ||
    ![head, base ?? head].every(
      (id) => typeof id === 'string' && OBJECT_ID.test(id),
    ) ||
    typeof head !== 'string' ||
    (base !== undefined && typeof base !== 'string') ||
    typeof title !== 'string' ||
    !Array.isArray(filters) ||
    !filters.every((name) => typeof name === 'string')
  ) {
    return undefined;
  }
  return {
    ...{ root, head, title, filters, page: cut.page },
    ...(base !== undefined && { base }),
  };
}
