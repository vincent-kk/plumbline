import {
  BLAME_ERROR,
  type BlameError,
} from '@plumbline/core/tools/blame-engine';
import { GIT_ERROR, type GitError } from '@plumbline/core/tools/git';
import { KEY_ERROR } from '@plumbline/core/tools/key-memory';
import { PRESENTATION } from '../../constants/presentation';

/** A status bar text, the reason shown in its tooltip, and its built-in codicon. */
export interface StatusText {
  readonly text: string;
  readonly tooltip: string;
  /** A codicon id, such as `warning` or `sync~spin`. */
  readonly icon: string;
  /** What the user can do about it; a status without it needs nobody. */
  readonly fix?: {
    readonly act: 'fetch' | 'check' | 'settings';
    readonly text: string;
  };
}

/**
 * Picks the status bar text of a failure. A file without a history is no failure and shows nothing; what
 * git could not do shows that, or the file would seem to have none.
 * @param error - An answer of the blame engine, or a failure of the reads before it, which
 *   need no object a partial clone can lack.
 */
export function statusFor(
  error: BlameError | GitError,
): StatusText | undefined {
  switch (error.kind) {
    case GIT_ERROR.dubiousOwnership:
      return PRESENTATION.status.ownership;
    case BLAME_ERROR.deferredPartialClone:
      return PRESENTATION.status.deferred;
    case BLAME_ERROR.fetchFailed:
      return PRESENTATION.status.fetchFailed;
    case GIT_ERROR.gitMissing:
      return PRESENTATION.status.gitMissing;
    case GIT_ERROR.versionUnsupported:
      return PRESENTATION.status.gitOld;
    case BLAME_ERROR.notBlameable:
    case KEY_ERROR.noKey:
    case GIT_ERROR.cancelled:
      return undefined;
    default:
      return PRESENTATION.status.failed;
  }
}
