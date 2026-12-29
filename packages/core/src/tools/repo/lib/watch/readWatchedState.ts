import type { Dirent } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { samePath, systemKind } from '#core/tools/platform';
import {
  GIT_BOUNDARY_FILE,
  GIT_INDEX_FILE,
  GIT_STATE_NAME,
} from '../../constants/gitFileNames';
import type { RepoWorktree } from '../../types/repoWorktree';
import { LOCK_SUFFIX, type ChangeKinds } from './classifyChange';

/**
 * A text for each state of a worktree and for its index, which differs once that was written; nothing for one that could not
 * be read, of which only an event can tell.
 */
export type WatchedState = Readonly<
  Record<keyof ChangeKinds | 'index', string | undefined>
> & {
  /** When the newest change of any of the files was, or of a folder of references, in milliseconds. */
  readonly newest: number;
};

/** Notes the time of each file and folder that is looked at. */
interface Seen {
  newest: number;
}

const { config, head, packedRefs, reftable, refs, worktrees } = GIT_STATE_NAME;

/** Whether it is certain that there is nothing, and not only that it cannot be read. */
const isAbsent = (error: unknown) =>
  error instanceof Error &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR');

/** Gives nothing when one of them could not be read. */
const together = (all: readonly (string | undefined)[]) =>
  all.includes(undefined) ? undefined : all.join('\n');

/**
 * Tells one version of a file from another without reading it: no write leaves its number, its size and both of its times
 * the same. Empty when it is not there, and nothing when that is not known.
 */
async function versionOf(
  file: string,
  seen: Seen,
): Promise<string | undefined> {
  try {
    const found = await fs.stat(file, { bigint: true });
    seen.newest = Math.max(seen.newest, Number(found.ctimeMs));
    const { ctimeNs, ino, mtimeNs, size } = found;
    return [file, size, mtimeNs, ctimeNs, ino].join(' ');
  } catch (error) {
    return isAbsent(error) ? '' : undefined;
  }
}

/** Gives the versions of all files below a folder but for the locks of git, which hold nothing yet. */
async function versionsBelow(
  folder: string,
  seen: Seen,
): Promise<string | undefined> {
  const options = { recursive: true, withFileTypes: true } as const;
  let entries: Dirent[];
  try {
    entries = await fs.readdir(folder, options);
  } catch (error) {
    return isAbsent(error) ? '' : undefined;
  }
  const at = ({ parentPath, name }: Dirent) => path.join(parentPath, name);
  const folders = entries.filter((entry) => entry.isDirectory()).map(at);
  const files = entries
    .filter(
      (entry) => !entry.isDirectory() && !entry.name.endsWith(LOCK_SUFFIX),
    )
    .map(at);
  // What was deleted leaves only its time at the folder. That is no version, since a lock changes it too.
  await Promise.all([folder, ...folders].map((one) => versionOf(one, seen)));
  return together(
    await Promise.all(files.toSorted().map((file) => versionOf(file, seen))),
  );
}

/** Reads the versions of the files that all worktrees of a repository share, and of what each has checked out. */
async function readShared(commonDir: string, seen: Seen) {
  const others = path.join(commonDir, worktrees);
  const names = await fs
    .readdir(others)
    .catch((error: unknown) => (isAbsent(error) ? [] : undefined));
  const common = (name: string) => versionOf(path.join(commonDir, name), seen);
  const below = (folder: string) => versionsBelow(folder, seen);
  const [tables, loose, packed, settings, shallow, grafts] = await Promise.all([
    ...[reftable, refs].map((name) => below(path.join(commonDir, name))),
    ...[packedRefs, config].map(common),
    common(GIT_BOUNDARY_FILE.shallow),
    common(GIT_BOUNDARY_FILE.grafts),
  ]);
  /** What each worktree has checked out, by its git folder. */
  const checkedOut = new Map([[commonDir, await common(head)]]);
  for (const name of names ?? []) {
    const gitDir = path.join(others, name);
    const own = [versionOf(path.join(gitDir, head), seen)];
    const all = await Promise.all([...own, below(path.join(gitDir, reftable))]);
    checkedOut.set(gitDir, together(all));
  }
  return {
    ...{ tables, shallow, grafts, checkedOut },
    // What a branch follows is in the settings. Without the names of the worktrees nothing is known of what they have.
    refs: together([loose, packed, settings, names && '']),
  };
}

type Placed = Pick<RepoWorktree, 'gitDir' | 'commonDir'>;

/** Reads the version of the index of a worktree alone. */
export const readIndexVersion = ({ gitDir }: Placed) =>
  versionOf(path.join(gitDir, GIT_INDEX_FILE), { newest: 0 });

/**
 * Reads the versions of the files that `classifyChange` tells of, without starting git, for some worktrees of one repository
 * and in their order. What they share is read once: there can be thousands of references.
 * @param kind - The system, whose git can write the folder of a worktree otherwise than Node does.
 */
export async function readWatchedStates(
  all: readonly Placed[],
  kind = systemKind(),
): Promise<readonly WatchedState[]> {
  const [first] = all;
  if (first === undefined) {
    return [];
  }
  const seen: Seen = { newest: 0 };
  const shared = await readShared(first.commonDir, seen);
  const { checkedOut, grafts, shallow, tables } = shared;
  return Promise.all(
    all.map(async ({ commonDir, gitDir }) => {
      const isLinked = gitDir !== commonDir;
      const [own, ownTables, index] = await Promise.all([
        versionOf(path.join(gitDir, head), seen),
        isLinked ? versionsBelow(path.join(gitDir, reftable), seen) : '',
        readIndexVersion({ gitDir, commonDir }),
      ]);
      const others = [...checkedOut]
        .filter(([one]) => !samePath(one, gitDir, kind))
        .map(([, version]) => version);
      const inTables = together([ownTables, tables]);
      return {
        head: together([own, inTables]),
        refs: together([inTables, shared.refs, ...others]),
        ...{ index, shallow, grafts, newest: seen.newest },
      };
    }),
  );
}
