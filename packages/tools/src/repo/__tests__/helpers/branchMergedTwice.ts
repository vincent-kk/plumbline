import type { TestRepository } from '#tools/__tests__/helpers/testRepository';

/** A history of `main` that has the same branch from two merges, and where a clone of it has to end to lack the first one. */
export interface TwiceMerged {
  /** In `base` by the first merge, and in `head` by both. The oldest first. */
  readonly old: readonly string[];
  /** The first commit after the first merge. */
  readonly end: string;
  readonly base: string;
  readonly head: string;
  /** With this depth, a clone of `main` ends at `end` and has the whole branch. */
  readonly depth: number;
}

/**
 * Makes the history in an empty repository: a branch is merged into `main`, which goes on for some commits, and then what was built on
 * the branch meanwhile is merged as well.
 * @param env - What git is told besides, such as one time for all commits.
 */
export function branchMergedTwice(
  repository: TestRepository,
  env: Readonly<Record<string, string>> = {},
): TwiceMerged {
  const commit = (file: string, title: string) => {
    repository.write(file, `${title}\n`);
    return repository.commit(title, env);
  };
  const merge = (branch: string) => {
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '--no-edit', branch], { env });
  };
  const first = commit('main.txt', 'First');
  repository.run(['branch', '-M', 'main']);
  repository.run(['checkout', '-q', '-b', 'side']);
  const side = commit('side.txt', 'Side');
  repository.run(['checkout', '-q', 'main']);
  merge('side');
  const end = commit('main.txt', 'End');
  commit('main.txt', 'Between');
  const base = commit('main.txt', 'Base');
  commit('main.txt', 'After');
  repository.run(['checkout', '-q', 'side']);
  commit('side.txt', 'Later');
  repository.run(['checkout', '-q', 'main']);
  merge('side');
  return {
    ...{ old: [first, side], end, base },
    ...{ head: repository.head(), depth: 5 },
  };
}
