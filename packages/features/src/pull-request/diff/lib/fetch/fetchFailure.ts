import {
  GIT_ERROR,
  readMissingAccess,
  type GitError,
} from '@plumbline/tools/git';
import type { PullDiffFailure } from '../../types/pullDiff';
import { gitFailure } from '../gitFailure';

/** What a server says that does not give an object by its id; the second is git's own word. */
const ID_REFUSED = [
  /\bnot our ref [0-9a-f]{40}/,
  /Server does not allow request for unadvertised object/,
];

/**
 * Tells why a fetch failed, from git's English messages.
 * @returns `id-refused` only when the server clearly said so.
 */
export function fetchFailure(error: GitError): PullDiffFailure | 'id-refused' {
  const isExit =
    error.kind === GIT_ERROR.fatal || error.kind === GIT_ERROR.exit;
  if (!isExit) {
    return gitFailure(error);
  }
  // GitHub's API has just named the repository, so "not found" also means a sign-in here.
  const missing = readMissingAccess(error.stderr);
  if (missing !== undefined) {
    return { kind: missing === 'sign-in' ? 'git-sign-in' : 'git-host-key' };
  }
  const isRefused = ID_REFUSED.some((message) => message.test(error.stderr));
  return isRefused ? 'id-refused' : { kind: 'fetch-failed' };
}
