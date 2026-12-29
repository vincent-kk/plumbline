// filid:contract AC-blame-commit-info
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { GitRunner } from '#core/tools/git';
import { countingRunner } from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { createCommitInfoReader } from '../lib/commitInfo/createCommitInfoReader';
import { worktreeOf } from './helpers/blameFixture';

const logCalls = (calls: string[][]) =>
  calls.filter((call) => call[1] === 'log').length;

describe('createCommitInfoReader on real git', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const twoCommits = () => {
    repository = TestRepository.create();
    repository.write('f.txt', '1\n');
    const first = repository.commit('First summary line\n\nBody text');
    repository.write('f.txt', '2\n');
    const second = repository.commit('Second summary', {
      GIT_AUTHOR_NAME: 'Other Person',
      GIT_AUTHOR_EMAIL: 'other@example.invalid',
    });
    return { first, second };
  };

  it('reads names after the mailmap, mail, time and summary with one log call', async () => {
    const { first, second } = twoCommits();
    repository.write(
      '.mailmap',
      'Mapped Name <mapped@example.invalid> <author@example.invalid>\n',
    );
    const { runner, calls } = countingRunner();
    const read = await createCommitInfoReader(runner).read(
      repository.worktree(),
      [second, first, '0'.repeat(40)],
    );
    const time = Number(repository.text(['log', '-1', '--format=%at', first]));
    expect(read.ok && Object.fromEntries(read.value)).toEqual({
      [first]: {
        authorName: 'Mapped Name',
        authorMail: 'mapped@example.invalid',
        authorTime: time,
        summary: 'First summary line',
      },
      [second]: {
        authorName: 'Other Person',
        authorMail: 'other@example.invalid',
        authorTime: time + 60,
        summary: 'Second summary',
      },
    });
    expect(logCalls(calls)).toBe(1);
  });

  it('reads only commits it does not remember, per worktree, which follows its own .mailmap', async () => {
    const { first, second } = twoCommits();
    repository.run([
      'worktree',
      'add',
      '-q',
      '--detach',
      repository.sibling('linked'),
    ]);
    const linkedRepository = repository.adopt('linked');
    linkedRepository.write(
      '.mailmap',
      'Linked Name <linked@example.invalid> <author@example.invalid>\n',
    );
    const { runner, calls } = countingRunner();
    const reader = createCommitInfoReader(runner);
    const main = repository.worktree();
    const linked = worktreeOf(
      linkedRepository.root,
      path.join(main.gitDir, 'worktrees/linked'),
      main.gitDir,
    );
    const inMain = await reader.read(main, [first]);
    const inLinked = await reader.read(linked, [first, second]);
    await reader.read(main, [second, first]);
    await reader.read(linked, [second]);
    expect(inMain.ok && inMain.value.get(first)?.authorName).toBe(
      'Synthetic Author',
    );
    expect(inLinked.ok && inLinked.value.get(first)?.authorName).toBe(
      'Linked Name',
    );
    expect(logCalls(calls)).toBe(3);
  });

  it('reads what is asked for at once with one call, and waits for what is being read', async () => {
    const { first, second } = twoCommits();
    repository.write('f.txt', '3\n');
    const third = repository.commit('Third summary');
    const { runner, calls } = countingRunner();
    const reader = createCommitInfoReader(runner);
    const wt = repository.worktree();
    const summaries = async (commits: string[]) => {
      const read = await reader.read(wt, commits);
      return read.ok && [...read.value.values()].map(({ summary }) => summary);
    };
    const asked = Array.from({ length: 16 }, (_, at) =>
      summaries(at % 2 === 0 ? [second, first] : [first]),
    );
    // git runs from the next turn on.
    await new Promise(setImmediate);
    await expect.poll(() => logCalls(calls)).toBe(1);
    const meanwhile = [summaries([first]), summaries([third, second])];
    expect(await Promise.all(asked)).toEqual(
      asked.map((_, at) =>
        at % 2 === 0
          ? ['Second summary', 'First summary line']
          : ['First summary line'],
      ),
    );
    expect(await Promise.all(meanwhile)).toEqual([
      ['First summary line'],
      ['Third summary', 'Second summary'],
    ]);
    expect(logCalls(calls)).toBe(2);
  });

  it('gives the others their names when git cannot read one commit', async () => {
    const { first, second } = twoCommits();
    const { runner, calls } = countingRunner();
    const reader = createCommitInfoReader(runner);
    const wt = repository.worktree();
    const gone = 'e'.repeat(40);
    const alone = await reader.read(wt, [gone]);
    expect(alone.ok).toBe(false);
    // Nobody else waited, so git is not asked once more.
    expect(logCalls(calls)).toBe(1);
    const [one, bad, other] = await Promise.all([
      reader.read(wt, [first]),
      reader.read(wt, [second, gone]),
      reader.read(wt, [second]),
    ]);
    expect(one.ok && one.value.get(first)?.summary).toBe('First summary line');
    expect(other.ok && other.value.get(second)?.summary).toBe('Second summary');
    expect(bad).toEqual(alone);
    expect(logCalls(calls)).toBe(5);
  });

  it('keeps the commits read last, and reads one again that it lost', async () => {
    twoCommits();
    const commits = Array.from({ length: 8 }, (_, at) => {
      repository.write('f.txt', `${at}\n`);
      return repository.commit(`Summary ${at}`);
    });
    const { runner, calls } = countingRunner();
    const reader = createCommitInfoReader(runner, 4);
    const wt = repository.worktree();
    const summaries = async (asked: string[]) => {
      const read = await reader.read(wt, asked);
      return read.ok && [...read.value.values()].map(({ summary }) => summary);
    };
    const all = commits.map((_, at) => `Summary ${at}`);
    // More than are kept, and all of them are in the answer.
    expect(await summaries(commits.slice(0, 6))).toEqual(all.slice(0, 6));
    await summaries(commits.slice(6));
    const before = logCalls(calls);
    expect(await summaries(commits.slice(6))).toEqual(all.slice(6));
    expect(logCalls(calls)).toBe(before);
    expect(await summaries(commits.slice(0, 1))).toEqual(all.slice(0, 1));
    expect(logCalls(calls)).toBe(before + 1);
  });

  describe('its calls, which the test answers', () => {
    const [A, B, C] = ['a', 'b', 'c'].map((digit) => digit.repeat(40)) as [
      string,
      string,
      string,
    ];
    const record = (commit: string) => `${commit}\0n\0m\0${1}\0s\0`;
    const inTurn = () => new Promise(setImmediate);
    /** A reader over a git that waits for its answers. */
    const waitingReader = (limit?: number) => {
      const calls: { asked: string[]; answer(): void; fail(): void }[] = [];
      const run = (_: unknown, __: unknown, given?: { stdin?: Uint8Array }) =>
        new Promise((done, fail) => {
          const asked = Buffer.from(given?.stdin ?? [])
            .toString()
            .trim()
            .split('\n');
          const value = Buffer.from(asked.map(record).join(''));
          calls.push({
            asked,
            answer: () => done({ ok: true, value }),
            fail: () => fail(new Error('EMFILE')),
          });
        });
      const runner = { ...countingRunner().runner, run } as GitRunner;
      const reader = createCommitInfoReader(runner, limit);
      const wt = worktreeOf('/repo', '/repo/.git', '/repo/.git');
      return {
        calls,
        read: (...commits: string[]) => reader.read(wt, commits),
      };
    };

    it('begin once the turn is over, and never beside each other', async () => {
      const { calls, read } = waitingReader();
      const first = read(A);
      // Another one may come after some steps of the same turn.
      await Promise.resolve();
      expect(calls).toEqual([]);
      await inTurn();
      const others = [read(A, B), read(C)];
      await inTurn();
      expect(calls.map(({ asked }) => asked)).toEqual([[A]]);
      calls[0]?.answer();
      await first;
      await inTurn();
      expect(calls.map(({ asked }) => asked)).toEqual([[A], [B, C]]);
      calls[1]?.answer();
      const [both] = await Promise.all(others);
      expect(both?.ok && [...both.value.keys()]).toEqual([A, B]);
    });

    it('are made for each alone after one that threw for several', async () => {
      const { calls, read } = waitingReader();
      const both = [read(A), read(B)];
      await inTurn();
      calls[0]?.fail();
      await inTurn();
      expect(calls.map(({ asked }) => asked)).toEqual([[A, B], [A], [B]]);
      calls[1]?.answer();
      calls[2]?.fail();
      const [one, other] = await Promise.allSettled(both);
      expect(one).toMatchObject({ value: { ok: true } });
      expect(other).toMatchObject({ reason: new Error('EMFILE') });
    });

    it('take no name from an answer that waits for another one', async () => {
      const { calls, read } = waitingReader(1);
      const known = read(A);
      await inTurn();
      calls[0]?.answer();
      await known;
      const waiting = read(A, B);
      await inTurn();
      const others = read(C, 'd'.repeat(40), 'e'.repeat(40));
      calls[1]?.answer();
      const read1 = await waiting;
      expect(read1.ok && [...read1.value.keys()]).toEqual([A, B]);
      await inTurn();
      calls[2]?.answer();
      const read2 = await others;
      expect(read2.ok && read2.value.size).toBe(3);
    });

    it('go on after one that threw', async () => {
      const { calls, read } = waitingReader();
      const broken = read(A);
      await inTurn();
      const next = read(B);
      calls[0]?.fail();
      await expect(broken).rejects.toThrow('EMFILE');
      await inTurn();
      calls[1]?.answer();
      expect((await next).ok).toBe(true);
    });
  });

  it('keeps clones apart', async () => {
    const { first } = twoCommits();
    repository.run(
      [
        'clone',
        '-q',
        '--no-local',
        repository.root,
        repository.sibling('clone'),
      ],
      { cwd: path.dirname(repository.root) },
    );
    const { runner, calls } = countingRunner();
    const reader = createCommitInfoReader(runner);
    await reader.read(repository.worktree(), [first]);
    const clone = repository.adopt('clone');
    const other = await reader.read(clone.worktree(), [first]);
    expect(other.ok && other.value.get(first)?.summary).toBe(
      'First summary line',
    );
    expect(logCalls(calls)).toBe(2);
  });
});
