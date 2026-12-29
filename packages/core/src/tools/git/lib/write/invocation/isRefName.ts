/** What no part of a reference name may hold: control characters, a space and git's own signs. */
// eslint-disable-next-line no-control-regex -- a name with one is what this finds
const FORBIDDEN = /[\u0000-\u0020\u007f~^:?*[\\]|\.\.|@\{/;

/** A part that begins with a dot, ends like a lock file, or is empty. */
const isBadPart = (part: string) =>
  part === '' || part.startsWith('.') || part.endsWith('.lock');

/**
 * Tells whether git takes a name for a branch, a tag or a remote, by the rules of
 * `git check-ref-format`. A name that begins with `-` can exist, but git makes none.
 * @param name - A short name, without `refs/heads/`.
 */
export const isRefName = (name: string): boolean =>
  !FORBIDDEN.test(name) &&
  !name.endsWith('.') &&
  !name.split('/').some(isBadPart);
