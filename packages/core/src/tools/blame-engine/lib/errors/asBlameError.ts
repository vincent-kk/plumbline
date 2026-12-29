import { GIT_ERROR } from '#core/tools/git';
import type { KeyError } from '#core/tools/key-memory';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import type { BlameError } from '#core/tools/blame-engine/types/fileBlame';

/**
 * What `blame` and `cat-file` say of a path they cannot find in a revision. Without lazy
 * fetching they say the same when a tree on the way to it is missing.
 */
const PATH_NOT_FOUND = /no such path|exists on disk, but not in/;

/** What they say of a path that is not on the disk either. */
const NOT_ON_DISK =
  /cannot lstat .*: No such file or directory|path .* does not exist in /i;

/** What git says when it could not fetch by itself, as it may for a user's request. */
const LAZY_FETCH_FAILED = /could not fetch .* from promisor remote/;

/** The object id git names in a message, such as `could not fetch <id> from promisor remote`. */
const namedObject = (stderr: string) =>
  /\b([0-9a-f]{64}|[0-9a-f]{40})\b/.exec(stderr)?.[1];

/**
 * The blame error that a failure of git or of the key stands for; every failure that
 * leaves the engine goes through here. In a partial clone, missing data, with the object
 * git named, and a path git cannot find are `deferred-partial-clone`, and a
 * fetch git failed to make by itself is `fetch-failed` (card `bl-10`). In any other
 * repository nothing can fetch a missing object, so it is a failure of git. A path that is not there is
 * `not-blameable`. Every other failure stays what it is: the file has a history, and git can find it again.
 * @param partialClone - Whether the repository is a partial clone.
 */
export function asBlameError(
  error: KeyError,
  partialClone: boolean,
): BlameError {
  if (error.kind === GIT_ERROR.dataNotFetched) {
    if (!partialClone) {
      return { kind: GIT_ERROR.fatal, code: 128, stderr: error.stderr };
    }
    const missing = namedObject(error.stderr);
    return {
      kind: BLAME_ERROR.deferredPartialClone,
      ...(missing === undefined ? {} : { missing }),
    };
  }
  if (error.kind === GIT_ERROR.fatal) {
    if (LAZY_FETCH_FAILED.test(error.stderr)) {
      return { kind: BLAME_ERROR.fetchFailed, reason: error.kind };
    }
    if (PATH_NOT_FOUND.test(error.stderr)) {
      const { deferredPartialClone, notBlameable } = BLAME_ERROR;
      return { kind: partialClone ? deferredPartialClone : notBlameable };
    }
    if (NOT_ON_DISK.test(error.stderr)) {
      return { kind: BLAME_ERROR.notBlameable };
    }
  }
  return error;
}
