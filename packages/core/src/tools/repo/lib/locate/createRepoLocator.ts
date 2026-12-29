import * as path from 'node:path';
import { isWithin, systemKind } from '#core/tools/platform';
import {
  createSharedRead,
  GIT_ERROR,
  type GitRunner,
  type SharedRead,
} from '#core/tools/git';
import type { RepoLocator, RepoWorktree } from '../../types/repoWorktree';
import { detectPartialClone } from '../partialClone/detectPartialClone';
import { readFolderAnswer, type FolderAnswer } from './readFolderAnswer';

/**
 * Milliseconds that git has for each question about a folder. It takes a few, so one that takes longer hangs, and
 * would keep folders of other repositories waiting, of which nobody knows yet that they are others.
 */
const LOCATE_LIMIT_MS = 10_000;
/**
 * How many times that long git has at most where it was too short before. A drive can always need more, and would
 * else never have an answer.
 */
const LONGEST_TIMES = 12;

/** The share of the pool for folders of which nothing is known yet: all of them can be of one repository. */
const UNKNOWN_SHARE = 'unknown';

/**
 * Creates the discovery of card `repo-1`, which remembers each folder's worktree for
 * the session. Requests for one folder that overlap share one git call. An answer of
 * "not a repository" and a failure are dropped once they arrive, as is one that somebody gave up, so the next request
 * asks again: the user may have run `git init` meanwhile.
 * @param runner - Starts every git call; each runs in the folder that holds the file.
 * @param limitMs - Milliseconds after which git is taken to hang there; a folder where it did has twice as long the
 *   next time.
 * @param kind - The system, whose git and editor can write one folder in two ways.
 * @returns The locator; it remembers nothing until a file is located.
 */
export function createRepoLocator(
  runner: GitRunner,
  limitMs = LOCATE_LIMIT_MS,
  kind = systemKind(),
): RepoLocator {
  const folders = new Map<string, SharedRead<FolderAnswer | undefined>>();
  const gitDirs = new Map<string, string>();
  const known = new Map<string, RepoWorktree>();
  const listeners = new Set<(wt: RepoWorktree) => void>();
  const partial = new Map<string, SharedRead<boolean>>();
  /** The time that git has in some folders and below them, where it needed more. */
  const longer = new Map<string, number>();
  const limitOf = (folder: string) =>
    [...longer]
      .filter(([slow]) => isWithin(slow, folder, kind))
      .reduce((longest, [, ms]) => Math.max(longest, ms), limitMs);
  const isPartialClone = async (
    { root }: { root: string },
    commonDir: string,
    signal: AbortSignal,
    limit: number,
  ) => {
    const forgetIt = () => void partial.delete(commonDir);
    const asked =
      partial.get(commonDir) ??
      createSharedRead(
        (ended) =>
          detectPartialClone(
            runner,
            { root, commonDir },
            {
              ...{ limitMs: limit, signal: ended },
            },
          ),
        forgetIt,
      );
    partial.set(commonDir, asked);
    const found = await asked.wait(signal);
    if (!found.ok) {
      forgetIt();
    }
    return found;
  };
  /** The known worktree that a folder seems to be in, whose share its first question counts for. */
  const shareOf = (folder: string) =>
    [...known.values()].find(({ root }) => isWithin(root, folder, kind))
      ?.commonDir ?? UNKNOWN_SHARE;
  const ask = (folder: string) => {
    const limit = limitOf(folder);
    const read = async (signal: AbortSignal) => {
      const answer = await readFolderAnswer(
        runner,
        folder,
        (...asked) => isPartialClone(...asked, limit),
        { limitMs: limit, share: shareOf(folder), signal },
      );
      if (!answer.ok && answer.error.kind === GIT_ERROR.killed) {
        longer.set(folder, Math.min(limit * 2, limitMs * LONGEST_TIMES));
      } else if (answer.ok && answer.value && limit > limitMs) {
        longer.set(answer.value.worktree.root, limit);
      }
      return answer;
    };
    const asked = createSharedRead(read, () => folders.delete(folder));
    folders.set(folder, asked);
    return asked;
  };
  return {
    locate: async (filePath, signal) => {
      const folder = path.dirname(filePath);
      const asked = folders.get(folder) ?? ask(folder);
      const answer = await asked.wait(signal);
      if (answer.ok && answer.value !== undefined) {
        const { worktree } = answer.value;
        gitDirs.set(folder, worktree.gitDir);
        const isNew = !known.has(worktree.gitDir);
        known.set(worktree.gitDir, worktree);
        if (isNew) {
          listeners.forEach((listener) => listener(worktree));
        }
      } else if (folders.get(folder) === asked) {
        folders.delete(folder);
      }
      if (!answer.ok) {
        return answer;
      }
      if (answer.value === undefined) {
        return { ok: true, value: undefined };
      }
      const name = Buffer.from(path.basename(filePath));
      return {
        ok: true,
        value: {
          worktree: answer.value.worktree,
          path: Buffer.concat([answer.value.prefix, name]),
        },
      };
    },
    known: (gitDir) => known.get(gitDir),
    onKnown: (listener) => {
      listeners.add(listener);
      return { dispose: () => listeners.delete(listener) };
    },
    forget: (gitDir) => {
      for (const [folder, dir] of gitDirs) {
        if (gitDir === undefined || dir === gitDir) {
          folders.delete(folder);
          gitDirs.delete(folder);
        }
      }
      if (gitDir === undefined) {
        folders.clear();
      } else {
        known.delete(gitDir);
      }
      partial.clear();
    },
  };
}
