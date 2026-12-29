import { REF_FOLDER } from '@plumbline/core/src/features/graph/data/constants/refFolders';
import type {
  GraphLocalBranch,
  GraphRefs,
  GraphRemoteBranch,
  GraphStash,
  GraphTag,
} from '@plumbline/core/src/features/graph/data/types/graphRefs';
import type { MadeUpCommit, MadeUpPull } from './madeUpRepository';

const HOUR = 3600;

/** A full commit id that looks like one and is the same in every build. */
function idOf(count: number): string {
  let seed = count + 1;
  let id = '';
  while (id.length < 40) {
    seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9;
    seed = Math.imul(seed ^ (seed >>> 12), 0x297a2d39);
    id += ((seed ^ (seed >>> 15)) >>> 0).toString(16).padStart(8, '0');
  }
  return id.slice(0, 40);
}

/**
 * Makes a history commit by commit, the oldest first.
 * @param ids - The full ids of commits that another part of a scene shows as well, by their titles.
 */
export function createHistory(
  startSeconds: number,
  ids: Readonly<Record<string, string>> = {},
) {
  const commits: MadeUpCommit[] = [];
  const tips = new Map<string, string>();
  const pulls = new Map<string, MadeUpPull>();
  const branches: GraphLocalBranch[] = [];
  const remoteBranches: GraphRemoteBranch[] = [];
  const tags: GraphTag[] = [];
  const stashes: GraphStash[] = [];
  let now = startSeconds;
  const at = (id: string) =>
    commits.find(({ commit }) => commit === id)?.at ?? now;
  const add = (
    line: string,
    parents: readonly string[],
    subject: string,
    author: string,
    hours: number,
  ) => {
    now += Math.round(hours * HOUR);
    const commit = ids[subject] ?? idOf(commits.length);
    commits.push({ commit, parents, subject, author, at: now });
    tips.set(line, commit);
    return commit;
  };
  const tip = (line: string) => tips.get(line) ?? '';
  return {
    tip,
    /** Adds a commit to a line of work, a word of this file alone. */
    commit: (line: string, subject: string, author: string, hours = 5) =>
      add(line, tips.has(line) ? [tip(line)] : [], subject, author, hours),
    /** Begins a line at the end of another one. */
    fork: (line: string, from: string) => void tips.set(line, tip(from)),
    merge: (
      into: string,
      from: string,
      subject: string,
      author: string,
      hours = 3,
    ) => add(into, [tip(into), tip(from)], subject, author, hours),
    pull: (commit: string, pull: MadeUpPull) => void pulls.set(commit, pull),
    /** @param more - What it follows, and the worktree that has it. */
    branch: (
      name: string,
      commit: string,
      more: Pick<GraphLocalBranch, 'upstream' | 'otherWorktree'> = {},
    ) =>
      void branches.push({
        ref: REF_FOLDER.branches + name,
        name,
        commit,
        committedAt: at(commit),
        ...more,
      }),
    remote: (name: string, commit: string, remote = 'origin') =>
      void remoteBranches.push({
        ref: `refs/remotes/${remote}/${name}`,
        name,
        commit,
        committedAt: at(commit),
        remote,
      }),
    tag: (name: string, commit: string) => void tags.push({ name, commit }),
    stash: (message: string, parent: string, author: string) => {
      now += HOUR;
      const commit = idOf(commits.length);
      commits.push({
        ...{ commit, parents: [parent], subject: message, author, at: now },
        isStash: true,
      });
      stashes.unshift({ name: '', message, commit, parent });
    },
    /** @param current - The branch that is checked out. */
    take: (current: string | { readonly detached: string }) => {
      const head: GraphRefs['head'] =
        typeof current === 'string'
          ? {
              kind: 'branch',
              name: current,
              commit:
                branches.find(({ name }) => name === current)?.commit ?? '',
            }
          : { kind: 'detached', commit: current.detached };
      const refs: GraphRefs = {
        ...{ head, branches, remoteBranches, tags },
        stashes: stashes.map((one, index) => ({
          ...one,
          name: `stash@{${index}}`,
        })),
        unreadable: [],
      };
      return { commits: [...commits].reverse(), refs, pulls };
    },
  };
}
