import type { RowPull } from '@apps/graph/view/types/row';
import type { MadeUpRepository } from './madeUpRepository';

/** What `scripts/measure/graph/collectGraph.ts` writes. */
export interface CollectedGraph {
  readonly name: string;
  /** The id, the parents, the time and the name of the author, and the title. */
  readonly commits: readonly (readonly [
    string,
    readonly string[],
    number,
    string,
    string,
  ])[];
  /** The whole name, the commit, and its time. */
  readonly refs: readonly (readonly [string, string, number])[];
}

const REMOTE = 'refs/remotes/origin/';
const TAG = 'refs/tags/';
/** GitHub writes the number of a pull request here when it squashes one. */
const SQUASHED = /\(#(\d+)\)$/;

/** Makes a repository for the preview from a real one, with its main branch checked out. */
export function realRepository({
  commits,
  name,
  refs,
}: CollectedGraph): MadeUpRepository {
  const remoteBranches = refs
    .filter(([ref]) => ref.startsWith(REMOTE))
    .map(([ref, commit, committedAt]) => ({
      ...{ ref, commit, committedAt, remote: 'origin' },
      name: ref.slice(REMOTE.length),
    }));
  const main = remoteBranches.find((one) => one.name === 'main');
  const branches = main
    ? [
        {
          ...{ ref: 'refs/heads/main', name: 'main', commit: main.commit },
          ...{ committedAt: main.committedAt, upstream: { ref: main.ref } },
        },
      ]
    : [];
  const pulls = new Map<string, RowPull>();
  commits.forEach(([commit, , , , subject]) => {
    const [, number] = SQUASHED.exec(subject) ?? [];
    if (number !== undefined) {
      pulls.set(commit, { number: Number(number), state: 'merged' });
    }
  });
  return {
    name,
    pulls,
    commits: commits.map(([commit, parents, at, author, subject]) => ({
      ...{ commit, parents, at, author, subject },
    })),
    changes: { changed: 0, untracked: 0, conflicted: 0 },
    refs: {
      head: main
        ? { kind: 'branch', name: 'main', commit: main.commit }
        : { kind: 'unborn', name: 'main' },
      ...{ branches, remoteBranches, stashes: [], unreadable: [] },
      tags: refs
        .filter(([ref]) => ref.startsWith(TAG))
        .map(([ref, commit]) => ({ name: ref.slice(TAG.length), commit })),
    },
  };
}
