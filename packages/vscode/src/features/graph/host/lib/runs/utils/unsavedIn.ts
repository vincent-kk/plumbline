import * as path from 'node:path';

/** Whether a path from a folder leads out of it. The name of a file can begin with two dots as well. */
const isOutside = (name: string) =>
  name === '..' || name.startsWith(`..${path.sep}`) || path.isAbsolute(name);

/**
 * Gives the files that lie in a worktree, by their paths in it as git writes them.
 * @param root - The top of the worktree.
 * @param files - Absolute paths.
 */
export const unsavedIn = (
  root: string,
  files: readonly string[],
): readonly string[] =>
  files
    .map((file) => path.relative(root, file))
    .filter((name) => !isOutside(name))
    .map((name) => name.replaceAll(path.sep, '/'));
