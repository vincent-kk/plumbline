import { askGit } from './askGit.mjs';

/**
 * Lists what changed since a commit, with what is not committed yet.
 * @param {string} since - The commit. One that git does not know, such as the zeros that GitHub gives for a new branch, is allowed.
 * @returns {string[] | undefined} The files from the top of the repository, with both names of one that moved, since code can become a
 *   document; nothing when git cannot tell.
 */
export function changedFiles(since) {
  const lists = [
    askGit(
      ...['diff', '--name-only', '--no-renames', '-z'],
      ...['--end-of-options', since],
    ),
    askGit(
      ...['ls-files', '--others', '--exclude-standard', '--full-name', '-z'],
    ),
  ];
  return lists.includes(undefined)
    ? undefined
    : lists.flatMap((list) => list.split('\0').filter(Boolean));
}
