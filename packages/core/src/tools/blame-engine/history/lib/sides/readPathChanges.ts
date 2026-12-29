import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type Result,
  type Sha,
} from '#core/tools/git';
import { EACH_PARENT } from '#core/tools/blame-engine/constants/gitTexts';
import { ADDED } from '../../constants/changeLetters';
import { PATH_CHANGES } from '../../constants/sideWalk';
import type { Ask, PathChanges } from '../../types/sideWalk';

/** A letter for a change, which git puts on a line of its own after the commit. */
const LETTER = /^\n?([A-Z])$/;

/** Reads the output: the ids of a commit and its parents, and after them a letter and a path for each change; a merge comes once for each parent. */
function parsePathChanges(output: Uint8Array, path: string): PathChanges {
  const fields = Buffer.from(output).toString('utf8').split('\0');
  const letters = new Map<Sha, string>();
  const added = new Map<Sha, number>();
  let commit = '';
  let isMerge = false;
  let isMergedIn = false;
  for (let at = 0; at < fields.length; at += 1) {
    const [, letter] = LETTER.exec(fields[at] ?? '') ?? [];
    if (letter === undefined) {
      const [id = '', ...parents] = (fields[at] ?? '').split(' ');
      if (id !== '') {
        commit = id;
        isMerge = parents.length > 1;
      }
      continue;
    }
    at += 1;
    // git also tells of what lies below the path where that was a folder.
    if (fields[at] === path) {
      letters.set(commit, letter);
      if (letter === ADDED) {
        added.set(commit, (added.get(commit) ?? 0) + 1);
        isMergedIn ||= isMerge;
      }
    }
  }
  return { letters, added, isMergedIn };
}

/** Reads what every commit that leads to `head` did to one path, in one call that needs no contents. */
export async function readPathChanges(
  ask: Ask,
  head: Sha,
  path: string,
): Promise<Result<PathChanges, GitError>> {
  const { beforePaths, noRenames, nulTerminated } = GIT_OPTION;
  const options = [...PATH_CHANGES, EACH_PARENT, noRenames, nulTerminated];
  const words = [GIT_SUBCOMMAND.log, ...options, head, beforePaths, path];
  const read = await ask(words);
  return read.ok
    ? { ok: true, value: parsePathChanges(read.value, path) }
    : read;
}
