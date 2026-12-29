import type { PullDiff } from '@plumbline/core/features/pull-request/diff';
import type { MadeUpPull } from '../madeUpPull';
import { changedFileOf } from './changedFileOf';

/** To count the lines of thousands of files takes longer than anything that a scene shows. */
const made = new WeakMap<MadeUpPull, PullDiff>();

/** Gives the diff of a made-up pull request, with the facts that GitHub would tell of it. */
export function diffOf(pull: MadeUpPull): PullDiff {
  const known = made.get(pull);
  if (known !== undefined) {
    return known;
  }
  const { base, head, number, state, title } = pull;
  // git sorts by the bytes of a path, whose letters are plain here.
  const files = pull.files
    .map(changedFileOf)
    .toSorted((one, other) => (one.path < other.path ? -1 : 1));
  const sum = (of: 'additions' | 'deletions') =>
    files.reduce((all, one) => all + (one[of] ?? 0), 0);
  const facts = {
    ...{ number, title, state, head },
    ...{ base: { name: 'main', commit: base }, files: files.length },
    ...{ additions: sum('additions'), deletions: sum('deletions') },
  };
  const diff = { facts, base, files };
  made.set(pull, diff);
  return diff;
}
