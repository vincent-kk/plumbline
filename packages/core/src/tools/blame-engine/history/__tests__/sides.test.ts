// filid:contract AC-history-sides
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { oddName } from '#core/__tests__/helpers/oddName';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import { ofVersion } from '#core/__tests__/helpers/ofVersion';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { gitCan, type GitRunner } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { listFileHistory } from '../lib/listFileHistory';
import { randomHistory, type HistoryKind } from './helpers/randomHistory';

const asOld = (runner: GitRunner) => ofVersion(runner, '2.50.0');

const LINES = Array.from({ length: 30 }, (_, at) => `line ${at + 1}`);
const textWith = (at: number, line: string) =>
  `${LINES.with(at - 1, line).join('\n')}\n`;

// Only a git that does it can be the judge.
const canJudge = await gitCan(testRunner(), 'followsEachSide');

describe('a file history with a name for each side', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  type Options = Parameters<typeof listFileHistory>[5];
  const list = (
    runner: GitRunner,
    name: string,
    limit = 200,
    wt: RepoWorktree = repository.worktree(),
    options: Options = {},
  ) =>
    listFileHistory(
      ...([runner, wt, repository.head(), Buffer.from(name), limit] as const),
      options,
    );
  const summaries = async (name: string, limit?: number) => {
    const listed = await list(asOld(testRunner()), name, limit);
    return listed.ok
      ? listed.value.entries.map(({ summary }) => summary)
      : listed.error.kind;
  };
  /** Compares the walk with git itself where that can judge it. */
  const expectAsGit = async (
    ...asked: [string, number?, RepoWorktree?, Options?]
  ) => {
    const walked = await list(asOld(testRunner()), ...asked);
    if (canJudge) {
      expect(walked).toEqual(await list(testRunner(), ...asked));
    }
    return walked;
  };
  const commit = (path: string, at: number, summary: string) => {
    repository.write(path, textWith(at, summary));
    return repository.commit(summary);
  };
  const on = (branch: string, ...options: string[]) =>
    repository.run(['switch', '-q', ...options, branch]);
  const move = (from: string, to: string, summary: string) => {
    repository.run(['mv', '--', from, to]);
    return repository.commit(summary);
  };
  const merge = (...branches: string[]) => {
    repository.tick();
    repository.run([...['merge', '-q', '--no-ff', '-m', 'Merge'], ...branches]);
  };
  /** A branch changes a file under its old name while `main` renames it. */
  const renamedOnMain = (from: string, to: string) => {
    repository = TestRepository.create();
    commit(from, 1, 'Add');
    on('side', '-c');
    commit(from, 25, 'On the branch');
    on('main');
    move(from, to, 'Rename');
    merge('side');
    repository.write(to, `${repository.text(['show', `HEAD:${to}`])}\nmore\n`);
    repository.commit('After');
  };

  it.each<[HistoryKind, number]>([
    ...[1, 2].map((seed): [HistoryKind, number] => ['ordinary', seed]),
    ...[1, 2, 3].map((seed): [HistoryKind, number] => ['extreme', seed]),
  ])(
    'is that of git for every file of an %s random history, seed %i',
    async (kind, seed) => {
      repository = randomHistory(kind, seed, 70);
      const files = repository.text(['ls-files']).split('\n');
      for (const file of files) {
        expect((await expectAsGit(file)).ok).toBe(true);
      }
    },
    180_000,
  );

  it.each([
    ['a space', 'old name.txt', 'new name.txt'],
    ['other letters', '옛 이름.txt', '새 이름.txt'],
    ['a line break', oddName('old\nname.txt'), oddName('new\nname.txt')],
    ['signs of a pattern', oddName('old[a]*.txt'), oddName(':(glob)new?.txt')],
    ['a dash first', '-old.txt', '-new.txt'],
    ['one letter, as git has for a change', 'A', 'R'],
  ])('knows names with %s', async (_, from, to) => {
    renamedOnMain(from, to);
    expect(await summaries(to)).toEqual([
      ...['After', 'Rename', 'On the branch', 'Add'],
    ]);
    await expectAsGit(to);
  });

  it('goes on through a merge that itself renamed the file', async () => {
    repository = TestRepository.create();
    commit('old.txt', 1, 'Add');
    on('side', '-c');
    commit('old.txt', 25, 'On the branch');
    on('main');
    commit('old.txt', 5, 'On main');
    repository.run(['merge', '-q', '--no-ff', '--no-commit', 'side']);
    repository.run(['mv', 'old.txt', 'new.txt']);
    repository.commit('Merge and rename');
    expect(await summaries('new.txt')).toEqual([
      ...['On main', 'On the branch', 'Add'],
    ]);
    await expectAsGit('new.txt');
  });

  it('follows every side of a merge of three', async () => {
    repository = TestRepository.create();
    commit('old.txt', 1, 'Add');
    for (const branch of ['one', 'two']) {
      on(branch, '-c');
      commit('old.txt', branch === 'one' ? 12 : 25, `On ${branch}`);
      on('main');
    }
    move('old.txt', 'new.txt', 'Rename');
    repository.tick();
    // git's own merge of three does not find a renamed file.
    const parents = ['main', 'one', 'two'].flatMap((one) => ['-p', one]);
    const words = ['commit-tree', ...parents, '-m', 'Merge', 'main^{tree}'];
    repository.run(['reset', '-q', '--hard', repository.text(words)]);
    expect(await summaries('new.txt')).toEqual([
      ...['Rename', 'On two', 'On one', 'Add'],
    ]);
    await expectAsGit('new.txt');
  });

  it('knows a file that was deleted and added again, and one that is a copy', async () => {
    renamedOnMain('old.txt', 'new.txt');
    repository.run(['rm', '-q', 'new.txt']);
    repository.commit('Delete');
    commit('new.txt', 3, 'Add again');
    repository.write('copy.txt', textWith(3, 'Add again'));
    repository.commit('Copy');
    await expectAsGit('new.txt');
    await expectAsGit('copy.txt');
  });

  it('has the names of the mailmap, and minds no setting of the user', async () => {
    renamedOnMain('old.txt', 'new.txt');
    repository.write('.mailmap', 'Mapped Name <author@example.invalid>\n');
    repository.commit('Map');
    for (const [key, value] of Object.entries({
      'log.follow': 'true',
      'log.diffMerges': 'combined',
      'log.date': 'relative',
      'diff.renames': 'false',
      'diff.relative': 'true',
      'diff.noprefix': 'true',
      'color.ui': 'always',
      'i18n.logOutputEncoding': 'ISO-8859-1',
    })) {
      repository.run(['config', key, value]);
    }
    const listed = await list(asOld(testRunner()), 'new.txt');
    expect(listed.ok && listed.value.entries).toHaveLength(4);
    expect(listed.ok && listed.value.entries[0]?.authorName).toBe(
      'Mapped Name',
    );
    await expectAsGit('new.txt');
  });

  it('begins under the former name while the new one is only staged', async () => {
    renamedOnMain('old.txt', 'new.txt');
    repository.run(['mv', 'new.txt', 'newer.txt']);
    expect(await summaries('newer.txt')).toHaveLength(4);
    await expectAsGit('newer.txt');
  });

  it('ends where a shallow clone was cut, and says so', async () => {
    renamedOnMain('old.txt', 'new.txt');
    const url = `file://${repository.root}`;
    const words = ['clone', '-q', '--depth=2', url];
    repository.run([...words, repository.sibling('shallow')]);
    const wt = repository.adopt('shallow').worktree();
    const listed = await list(asOld(testRunner()), 'new.txt', 200, wt);
    expect(listed.ok && listed.value.entries.at(-1)).toMatchObject({
      parentIsMissing: true,
    });
    await expectAsGit('new.txt', 200, wt);
  });

  it.each<HistoryKind>(['ordinary', 'extreme'])(
    'fetches nothing in the background in a clone without contents, and knows as much as git, in an %s history',
    async (kind) => {
      repository = randomHistory(kind, 5, 60);
      repository.run(['config', 'uploadpack.allowFilter', 'true']);
      const words = ['--no-local', '--filter=blob:none'];
      const url = `file://${repository.root}`;
      repository.run(['clone', '-q', ...words, url, repository.sibling('c')]);
      const wt = { ...repository.adopt('c').worktree(), partialClone: true };
      const packs = () => fs.readdirSync(path.join(wt.gitDir, 'objects/pack'));
      const before = packs();
      const answers = [];
      for (const file of repository.text(['ls-files']).split('\n')) {
        const options = { background: true };
        answers.push(await expectAsGit(file, 200, wt, options));
      }
      expect(packs()).toEqual(before);
      // Some are known without the contents, and of others git cannot even tell that.
      expect(new Set(answers.map(({ ok }) => ok))).toContain(true);
    },
    180_000,
  );

  it('ends at the limit, and says that there is more', async () => {
    renamedOnMain('old.txt', 'new.txt');
    expect(await summaries('new.txt', 2)).toEqual(['After', 'Rename']);
    const listed = await list(asOld(testRunner()), 'new.txt', 3);
    expect(listed.ok && listed.value.truncated).toBe(true);
    const whole = await list(asOld(testRunner()), 'new.txt', 4);
    expect(whole.ok && whole.value.truncated).toBe(false);
  });

  it('takes one more call where no side had another name, and none with a git that needs no help', async () => {
    repository = TestRepository.create();
    commit('a.txt', 1, 'Add');
    commit('a.txt', 2, 'Edit');
    const { calls, runner } = countingRunner();
    await list(asOld(runner), 'a.txt');
    expect(calls).toHaveLength(2);
    calls.length = 0;
    await list(ofVersion(runner, '2.56.0'), 'a.txt');
    expect(calls).toHaveLength(1);
  });

  it('starts nothing more once it is cancelled, wherever it is', async () => {
    renamedOnMain('old.txt', 'new.txt');
    const { calls, runner } = countingRunner();
    await list(asOld(runner), 'new.txt');
    const all = calls.length;
    expect(all).toBeGreaterThan(5);
    for (let last = 1; last <= all; last += 1) {
      const stop = new AbortController();
      let started = 0;
      const run: GitRunner['run'] = (...asked) => {
        started += 1;
        const answer = runner.run(...asked);
        if (started === last) {
          stop.abort();
        }
        return answer;
      };
      const { signal } = stop;
      const wt = repository.worktree();
      const old = asOld({ ...runner, run });
      expect(await list(old, 'new.txt', 200, wt, { signal })).toEqual({
        ...{ ok: false, error: { kind: 'cancelled' } },
      });
      expect(started).toBe(last);
    }
  });
});
