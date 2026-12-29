import type {
  GitError,
  GitRunner,
  Result,
  Worktree,
} from '@plumbline/tools/git';
import { GENERATED_NAMES } from '../../constants/generatedNames';
import {
  MOST_CHARACTERS,
  MOST_KEPT_BYTES,
  MOST_NEW_FILES,
} from '../../constants/limits';
import type { Change } from '../../types/change';
import { isNamed } from '../names/isNamed';
import { sizeOf } from '../texts/blockOf';
import { readDiff, type AskedDiff } from './readDiff';
import { readNewFile } from './readNewFile';
import type { CommitStatus } from './readStatus';

/** How many lines around a change are read, and how many when there is no room for that. */
const CONTEXT = { usual: 3, least: 1 } as const;

const lengthOf = (changes: readonly Change[]) =>
  changes.reduce((sum, change) => sum + sizeOf(change), 0);

/**
 * Reads the files of the next commit, with less of them the more there is.
 * @param namesOnly - The rules of the user for files of which only the name is sent.
 */
export async function readChanges(
  runner: GitRunner,
  wt: Worktree,
  { missing, staged, unstaged, untracked }: CommitStatus,
  namesOnly: readonly string[],
  signal: AbortSignal,
): Promise<Result<readonly Change[], GitError>> {
  const isStaged = staged.size > 0;
  const paths = isStaged ? staged : unstaged;
  const room = { left: MOST_KEPT_BYTES };
  const isWithheld = ({ oldPath, path }: Pick<Change, 'oldPath' | 'path'>) =>
    isNamed(namesOnly, path) ||
    (oldPath !== undefined && isNamed(namesOnly, oldPath));

  // It can be any of the new files by now, under a name that no rule knows.
  const mayBeMoved = !isStaged && missing.some((path) => isWithheld({ path }));
  const added: Change[] = [];
  for (const [at, path] of (isStaged ? [] : untracked).entries()) {
    if (signal.aborted) {
      return { ok: false, error: { kind: 'cancelled' } };
    }
    const none: Change = { path, status: 'added', lines: [], more: 0 };
    added.push(
      mayBeMoved || isWithheld({ path })
        ? { ...none, withheld: 'rule' }
        : at >= MOST_NEW_FILES
          ? { ...none, withheld: 'large' }
          : await readNewFile(wt.root, path, room),
    );
  }

  const read = async (
    context: number,
    withhold: AskedDiff['withhold'],
  ): Promise<Result<readonly Change[], GitError>> => {
    if (paths.size === 0) {
      return { ok: true, value: added };
    }
    const asked = { isStaged, context, paths, withhold };
    const own = { left: room.left };
    const changed = await readDiff(runner, wt, asked, own, signal);
    return changed.ok
      ? { ok: true, value: [...changed.value, ...added] }
      : changed;
  };
  const byRule: AskedDiff['withhold'] = (file) =>
    isWithheld(file) ||
    (mayBeMoved && ['added', 'renamed'].includes(file.status))
      ? 'rule'
      : undefined;
  const all = await read(CONTEXT.usual, byRule);
  if (!all.ok || lengthOf(all.value) <= MOST_CHARACTERS) {
    return all;
  }
  const isGenerated = ({ path }: Pick<Change, 'path'>) =>
    isNamed(GENERATED_NAMES, path);
  const withoutGenerated = (changes: readonly Change[]) =>
    changes.map((change): Change =>
      change.withheld === undefined && isGenerated(change)
        ? { ...change, withheld: 'generated', lines: [], more: 0 }
        : change,
    );
  const written = withoutGenerated(all.value);
  if (lengthOf(written) <= MOST_CHARACTERS) {
    return { ok: true, value: written };
  }
  const least = await read(
    CONTEXT.least,
    (file) => byRule(file) ?? (isGenerated(file) ? 'generated' : undefined),
  );
  return least.ok ? { ok: true, value: withoutGenerated(least.value) } : least;
}
