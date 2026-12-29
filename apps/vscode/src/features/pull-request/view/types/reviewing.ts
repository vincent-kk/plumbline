import type { ToHost } from '#vscode/features/pull-request/host';
import type { PageModel } from '../lib/model/createPageModel';
import type { PullShown } from './told';

/** What is folded, and whether the form is open: all that a new drawing must not lose. */
export interface Shape {
  isBodyFolded: boolean;
  isChangesFolded: boolean;
  isCommitsFolded: boolean;
  readonly foldedFolders: Set<string>;
  isFinishing: boolean;
}

/** The parts whose height the user can choose. */
export type Sized = 'preview' | 'description' | 'commits';

/** What every part of the page is drawn from, and what its presses do. */
export interface PageParts {
  readonly model: PageModel;
  readonly say: (message: ToHost) => void;
  readonly redraw: () => void;
  /** Gives the time in Unix seconds. */
  readonly now: () => number;
  /** Keeps how high a part is; its first height when it is missing. */
  readonly size: (part: Sized, height?: number) => void;
}

/** The same for the second step. */
export interface Reviewing extends PageParts {
  readonly pull: PullShown;
  readonly shape: Shape;
  /** How long ago the branch of the pull request was checked out while its page was shown; endless when it was not. */
  readonly msSinceArrival: () => number;
}
