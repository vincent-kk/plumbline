import {
  GIT_ERROR,
  MINIMUM_GIT,
  type GitError,
} from '@plumbline/core/tools/git';
import { KEY_ERROR } from '@plumbline/core/tools/key-memory';
import {
  BLAME_ERROR,
  type BlameError,
} from '@plumbline/core/tools/blame-engine';

/**
 * Says in a sentence why git gave no answer. What git itself wrote is not repeated: it can hold an address with a password.
 */
export function failureOf(error: GitError | BlameError): string {
  switch (error.kind) {
    case GIT_ERROR.gitMissing:
      return 'There is no git on the search path.';
    case GIT_ERROR.versionUnsupported:
      return `This git is too old; ${MINIMUM_GIT} or later is needed.`;
    case GIT_ERROR.dubiousOwnership:
      return 'git refuses this repository, since it belongs to another user. `git status` tells how to allow it.';
    case BLAME_ERROR.notBlameable:
    case KEY_ERROR.noKey:
      return 'git has no history of this file: it is not committed, or not there.';
    case BLAME_ERROR.deferredPartialClone:
    case BLAME_ERROR.fetchFailed:
    case GIT_ERROR.dataNotFetched:
      return 'This is a partial clone that lacks what is needed. `git blame` on the file fetches it.';
    default:
      return `git gave no answer (${error.kind}).`;
  }
}
