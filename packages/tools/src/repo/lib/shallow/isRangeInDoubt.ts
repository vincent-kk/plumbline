import {
  fieldsForm,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  readRecords,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#tools/git';
import type { RepoWorktree } from '../../types/repoWorktree';
import { readCutCommits } from './readCutCommits';

/** Prints the id, the parents that this clone knows, and the time of the commit. */
const FORM = fieldsForm(['%H', '%P', '%ct']);
/** Lists none before one that it is built on. */
const ORDER = ['--topo-order', '--reverse'];
/** Lists only what has no parent. A commit at which a shallow clone ends has none that git tells of. */
const WITHOUT_PARENT = '--max-parents=0';

const readCommits = async (
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  which: readonly string[],
) => {
  const { beforePaths, noShowSignature, nulTerminated } = GIT_OPTION;
  const form = [...ORDER, noShowSignature, nulTerminated, FORM.option];
  const listed = await runner.run(wt, [
    ...[GIT_SUBCOMMAND.log, ...form, ...which, beforePaths],
  ]);
  return listed.ok ? { ok: true as const, value: parse(listed.value) } : listed;
};

const parse = (output: Uint8Array) =>
  readRecords(output, FORM.count).map(([id = '', parents = '', time = '']) => ({
    id,
    parents: parents.split(' '),
    time: Number(time),
  }));

/**
 * Tells whether the end of a shallow clone can make the commits that `head` has and `base` has not wrong: some can be missing, or
 * `base` can have some of them behind the end.
 * @returns Whether it can, never for a whole repository; or the git failure.
 */
export async function isRangeInDoubt(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  { base, head }: { readonly base: Sha; readonly head: Sha },
): Promise<Result<boolean, GitError>> {
  const cut = await readCutCommits(wt);
  if (cut.size === 0) return { ok: true, value: false };
  const [listed, others, roots] = await Promise.all([
    readCommits(runner, wt, [head, `^${base}`]),
    readCommits(runner, wt, [base, `^${head}`]),
    readCommits(runner, wt, [WITHOUT_PARENT, base]),
  ]);
  if (!listed.ok) return listed;
  if (!others.ok) return others;
  if (!roots.ok) return roots;
  if ([...listed.value, ...others.value].some(({ id }) => cut.has(id))) {
    return { ok: true, value: true };
  }
  const ends = roots.value.filter(({ id }) => cut.has(id));
  /** When the commits were made that are built on every end which is not older than they are. */
  const sure = new Map<Sha, number>();
  for (const { id, parents, time } of listed.value) {
    const newer = ends.filter((end) => end.time >= time);
    if (newer.length === 0) continue;
    if (!parents.some((parent) => (sure.get(parent) ?? Infinity) <= time)) {
      const below = await readCommits(runner, wt, [WITHOUT_PARENT, id]);
      if (!below.ok) return below;
      const reached = new Set(below.value.map((root) => root.id));
      if (newer.some((end) => !reached.has(end.id))) {
        return { ok: true, value: true };
      }
    }
    sure.set(id, time);
  }
  return { ok: true, value: false };
}
