import * as fs from 'node:fs';
import { countingRunner } from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import type { GitRunner, Sha } from '#core/tools/git';
import type { GithubRepository } from '#core/tools/github';
import type { RepoWorktree } from '#core/tools/repo';
import { createLocalRules } from '../../lib/rules/createLocalRules';
import type { LocalAnswer } from '../../types/localAnswer';

/** The repository whose pull requests the tests ask for. */
export const UPSTREAM: GithubRepository = {
  host: 'github.com',
  kind: 'github',
  owner: 'o',
  repo: 'r',
};

/** A repository with one commit, and short ways to add commits and merges. */
export function historyFixture() {
  const repository = TestRepository.create();
  let files = 0;
  const commit = (title: string, env = {}) => {
    files += 1;
    repository.write(`file-${files}.txt`, `${files}\n`);
    return repository.commit(title, env);
  };
  commit('Start');
  const wt = repository.worktree();
  return {
    repository,
    wt,
    commit,
    /** Checks out `name`, created at `from` when that is given. */
    on: (name: string, from?: string) =>
      repository.run([
        'checkout',
        '-q',
        ...(from === undefined ? [name] : ['-b', name, from]),
      ]),
    /** Merges `branch` into the current one with a merge commit. */
    merge: (branch: string, title: string) => {
      repository.tick();
      repository.run(['merge', '-q', '--no-ff', '-m', title, branch]);
      return repository.head();
    },
    dispose: () => repository.dispose(),
  };
}

/**
 * Puts a history on `refs/remotes/<branch>` in which one commit of a merged side branch is
 * dated ten minutes after the seven that follow it, as by a machine whose clock ran ahead.
 * `rev-list <it> --not <branch>` stops before it learns that the branch contains it.
 * @returns The ids of that commit and of the branch.
 */
export function skewedHistory(repository: TestRepository, branch: string) {
  const start = 1_700_000_000;
  const minutes = (count: number) => start + 60 * count;
  const side = Array.from({ length: 8 }, (_, n) => ({
    parents: [n + 3],
    date: minutes(n + 2),
  }));
  const commits = [
    { parents: [], date: minutes(0) },
    { parents: [1], date: minutes(180) },
    { parents: [1], date: minutes(11) },
    ...side,
    { parents: [2, 11], date: minutes(240) },
  ];
  const input = commits
    .map(({ parents, date }, index) =>
      [
        `commit refs/remotes/${branch}`,
        `mark :${index + 1}`,
        `committer A <a@example.invalid> ${date} +0000`,
        'data 2',
        `m`,
        ...parents.map((mark, n) => `${n === 0 ? 'from' : 'merge'} :${mark}`),
        '',
      ].join('\n'),
    )
    .join('\n');
  const marks = repository.sibling('marks');
  repository.run(['fast-import', '--quiet', `--export-marks=${marks}`], {
    input: `reset refs/remotes/${branch}\n${input}\n`,
  });
  const ids = new Map(
    fs
      .readFileSync(marks, 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split(' ') as [string, Sha]),
  );
  return { early: ids.get(':3') ?? '', tip: ids.get(':12') ?? '' };
}

/**
 * Applies the rules once and returns the answers in the order asked.
 * @param repository - The repository asked, or `null` while the remote is undecided.
 */
export async function answersOf(
  wt: RepoWorktree,
  commits: readonly Sha[],
  base: Sha,
  repository: GithubRepository | null = UPSTREAM,
  inner?: GitRunner,
) {
  const { runner, calls } = countingRunner(inner);
  const answers = new Map<Sha, LocalAnswer | undefined>();
  const result = await createLocalRules(runner).apply(
    wt,
    commits,
    { base, repository: repository ?? undefined },
    (commit, answer) => answers.set(commit, answer),
  );
  return { result, calls, answers: commits.map((one) => answers.get(one)) };
}
