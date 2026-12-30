import { REMOTE_NAME } from '#tools/github';
import type { GitError, GitRunner, Result, Sha, Worktree } from '#tools/git';
import { resolveCommit } from '#tools/repo';
import { listOutside } from '../reach/listOutside';
import { listNotInside } from './listNotInside';

/** Where the candidates of card `prt-5` come from; empty while the remote is undecided. */
export interface BaseSources {
  /** The remote whose repository the pull requests live in. */
  readonly remote?: string;
  /** Whether `origin` names the same repository. */
  readonly sameAsOrigin?: boolean;
  /** The remote's default branch, when an answer of GitHub told it. */
  readonly defaultBranch?: string;
}

/** The commits judged against one base. */
export interface BaseGroup {
  readonly base: Sha;
  /** The first candidate reference that named the base. */
  readonly reference: string;
  readonly commits: readonly Sha[];
  /** The better candidates, in which git did not find them. */
  readonly passed: readonly Sha[];
}

/** The candidate references, best first. */
function candidatesOf(sources: BaseSources): readonly string[] {
  const { remote, sameAsOrigin, defaultBranch } = sources;
  const own = remote === undefined ? [] : [`refs/remotes/${remote}/HEAD`];
  if (remote !== undefined && defaultBranch !== undefined) {
    own.push(`refs/remotes/${remote}/${defaultBranch}`);
  }
  const origin = `refs/remotes/${REMOTE_NAME.origin}/HEAD`;
  return [...new Set([...own, ...(sameAsOrigin ? [origin] : []), 'HEAD'])];
}

/**
 * Gives each commit the first base that contains it (card `prt-5`).
 * @param commits - Full ids of commits the repository has.
 * @returns The groups, each commit in one; a commit no base contains is with the last
 *   base, in a group of its own where others were passed for it, and no group is given when there is no base at all.
 */
export async function findBases(
  runner: GitRunner,
  wt: Worktree,
  commits: readonly Sha[],
  sources: BaseSources,
  signal?: AbortSignal,
): Promise<Result<readonly BaseGroup[], GitError>> {
  const groups = new Map<Sha, BaseGroup>();
  const add = (base: Sha, reference: string, own: readonly Sha[]) => {
    const passed = [...groups.keys()];
    const known = groups.get(base) ?? { base, reference, commits: [], passed };
    groups.set(base, { ...known, commits: [...known.commits, ...own] });
  };
  let left = commits;
  let last: { base: Sha; reference: string } | undefined;
  for (const candidate of candidatesOf(sources)) {
    if (left.length === 0) {
      break;
    }
    const base = await resolveCommit(runner, wt, candidate, signal);
    if (!base.ok) {
      return base;
    }
    if (base.value === undefined) {
      continue;
    }
    last = { base: base.value, reference: candidate };
    // Another name of a base that was asked: what is left is not in it.
    if (groups.has(base.value)) {
      continue;
    }
    const outside = await listOutside(runner, wt, left, last.base, signal);
    if (!outside.ok) {
      return outside;
    }
    const seeming = outside.value;
    const still = await listNotInside(runner, wt, seeming, last.base, signal);
    if (!still.ok) {
      return still;
    }
    const inside = left.filter((commit) => !still.value.includes(commit));
    add(last.base, last.reference, inside);
    left = still.value;
  }
  const found = [...groups.values()].filter(
    (group) => group.commits.length > 0,
  );
  if (last !== undefined && left.length > 0) {
    // Any other candidate can hide them, also one that is worse than this base.
    const { base, reference } = groups.get(last.base) ?? last;
    const passed = [...groups.keys()].filter((id) => id !== base);
    const same = found.find((one) => one.base === base);
    if (same?.passed.length === passed.length) {
      const commits = [...same.commits, ...left];
      found[found.indexOf(same)] = { ...same, commits };
    } else {
      found.push({ base, reference, commits: left, passed });
    }
  }
  return { ok: true, value: found };
}
