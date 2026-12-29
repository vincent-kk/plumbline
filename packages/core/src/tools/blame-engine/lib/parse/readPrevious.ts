import { OBJECT_ID, type Sha } from '#core/tools/git';
import { unquoteCPath } from './unquoteCPath';

/**
 * Reads the value of a `previous` header: a commit id, a space, and a path that git
 * may have C-quoted.
 * @param value - The bytes after `previous `.
 * @returns The commit and path bytes, or `undefined` when either is malformed.
 */
export function readPrevious(
  value: Buffer,
): { commit: Sha; path: Uint8Array } | undefined {
  const space = value.indexOf(0x20);
  const commit = value.subarray(0, space).toString('latin1');
  const path = space > 0 ? unquoteCPath(value.subarray(space + 1)) : undefined;
  return OBJECT_ID.test(commit) && path !== undefined
    ? { commit, path }
    : undefined;
}
