import { GIT_ERROR, type GitError } from '@plumbline/core/tools/git';
import { REVISION_TEXT } from '../../constants/presentation';

/** The failures by which git says that it lacks the commit or the file. */
const NOT_THERE: readonly GitError['kind'][] = [
  GIT_ERROR.fatal,
  GIT_ERROR.dataNotFetched,
];

/** What stands in a decoded path for bytes that are not UTF-8. */
const NO_TEXT = String.fromCodePoint(0xfffd);

/** What git says when a remote did not give what it was asked for. */
const NOT_REACHED =
  /promisor remote|Could not read from remote|unable to read tree/;

/**
 * Tells why a revision cannot be shown, without git's text, which may hold a path.
 * @param isPartial - Whether the repository is a clone that lacks contents; in another one they are gone.
 * @param mayFetch - Whether git was allowed to ask the remote for them.
 * @param path - The path that was asked for, as it was decoded.
 */
export function revisionFailure(
  error: GitError,
  isPartial: boolean,
  mayFetch: boolean,
  path = '',
): string {
  const { gone, notFetched, notReached, notUtf8, unreadable } = REVISION_TEXT;
  if (!NOT_THERE.includes(error.kind)) {
    return `${unreadable} (${error.kind}).`;
  }
  if (path.includes(NO_TEXT)) {
    return notUtf8;
  }
  if (isPartial && !mayFetch) {
    // git tells a folder that was not fetched like a path that is not there.
    return notFetched;
  }
  const said = 'stderr' in error ? error.stderr : '';
  return isPartial && NOT_REACHED.test(said) ? notReached : gone;
}
