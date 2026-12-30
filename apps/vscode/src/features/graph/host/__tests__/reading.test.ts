// filid:contract AC-graph-host-reading
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { createReading, type Reading } from '../lib/reading/createReading';
import { GitRunError } from '@plumbline/tools/git';
import { requestOf } from '../lib/reading/requestOf';
import type { GraphForm } from '../types/graphForm';
import type { HostMessage } from '../types/hostMessage';
import { addCommits } from '@plumbline/tools/src/__tests__/helpers/addCommits';
import { FILTERS, FORM } from './helpers/everyRow';
import { hostFixture } from './helpers/hostFixture';

/** The calls that list the references and the rows. */
const LISTS = ['for-each-ref', 'log', 'rev-list'];

describe('the graph of a page', () => {
  let repository: TestRepository;
  let host: ReturnType<typeof hostFixture>;
  let said: HostMessage[];
  let reading: Reading;
  const request = (more: Partial<GraphForm> = {}) =>
    requestOf(repository.worktree(), FILTERS, { ...FORM, ...more });
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
    repository.write('a.txt', '2');
    repository.commit('Two');
    host = hostFixture();
    said = [];
    reading = createReading(
      ...([host.deps, repository.worktree(), request()] as const),
      (message) => said.push(message),
    );
  });
  afterEach(() => {
    reading.dispose();
    repository.dispose();
  });
  const kinds = () => said.splice(0).map(({ kind }) => kind);
  const last = <K extends HostMessage['kind']>(kind: K) =>
    said.findLast(
      (message): message is Extract<HostMessage, { kind: K }> =>
        message.kind === kind,
    );
  const show = async () => {
    reading.setVisible(true);
    await host.quiet();
  };

  it('is told once it is seen, with what is known besides', async () => {
    repository.run(['remote', 'add', 'o', '/nowhere']);
    const [head, base] = ['HEAD', 'HEAD~1'].map((name) =>
      repository.text(['rev-parse', name]),
    );
    repository.run(['update-ref', 'refs/remotes/o/main', base ?? '']);
    repository.run(['branch', '-q', '-u', 'o/main']);
    repository.write('b.txt', 'new');
    await host.quiet();
    expect([host.called(), kinds()]).toEqual([[], []]);
    await show();
    expect(last('state')?.state).toEqual({
      ...{ reading: 'whole', rows: 2, isUnindexed: true },
    });
    expect(last('refs')).toMatchObject({
      ...{ refs: { head: { commit: head } }, remotes: ['o'], missing: [] },
      distance: { ahead: 1, behind: 0 },
    });
    expect(last('changes')?.changes).toMatchObject({
      ...{ changed: 0, untracked: 1 },
    });
    // The names come before the rows, which wait for nothing else.
    const order = kinds();
    expect(order.indexOf('refs')).toBeLessThan(order.indexOf('rows'));
    expect(order.filter((kind) => kind === 'place')).toHaveLength(1);
    expect(host.looks).toHaveLength(1);
  });

  it('is read once for many changes while it is hidden, and not before it is seen', async () => {
    await show();
    reading.setVisible(false);
    host.called();
    said.length = 0;
    repository.write('a.txt', '3');
    repository.commit('Three');
    host.change({ refs: true });
    host.change({ head: true });
    reading.workChanged();
    reading.refresh();
    await host.quiet();
    expect([host.called(), kinds()]).toEqual([[], []]);
    await show();
    const calls = host.called();
    expect(calls.filter((one) => one === 'for-each-ref')).toHaveLength(1);
    expect(last('state')?.state.rows).toBe(3);
    // Seen again without a change, the rows are not read again.
    reading.setVisible(false);
    await show();
    expect(host.called().filter((one) => LISTS.includes(one))).toEqual([]);
  });

  it('reads again what it had not read to its end when it was hidden', async () => {
    reading.setVisible(true);
    await expect.poll(() => last('state')).toBeDefined();
    reading.setVisible(false);
    await host.quiet();
    expect(last('state')?.state.reading).toBe('reading');
    await show();
    expect(last('state')?.state).toMatchObject({ reading: 'whole', rows: 2 });
  });

  it('is read once for each change that the watch tells of, and for none that is none', async () => {
    await show();
    host.called();
    said.length = 0;
    repository.run(['branch', 'other']);
    host.change({ refs: true });
    await host.quiet();
    expect(host.called().filter((one) => one === 'for-each-ref')).toHaveLength(
      1,
    );
    expect(last('refs')?.refs.branches.map(({ name }) => name)).toEqual([
      ...['main', 'other'],
    ]);
    // The rows are the same.
    expect(kinds()).not.toContain('rows');
    // As by `git add` in a terminal: only what is not committed can be another.
    repository.write('new.txt', '1');
    host.staged();
    await host.quiet();
    expect(last('changes')?.changes.untracked).toBe(1);
    expect(host.called().filter((one) => LISTS.includes(one))).toEqual([]);
    reading.setVisible(false);
    host.staged();
    await host.quiet();
    expect(host.called()).toEqual([]);
    reading.setVisible(true);
    await host.quiet();
    host.called();
    host.change({ stopped: true });
    await host.quiet();
    expect([host.called(), last('state')?.state.isWatchLost]).toEqual([
      ...[[], true],
    ]);
    host.change({});
    expect(last('state')?.state.isWatchLost).toBeUndefined();
  });

  it('goes to another graph at the end when the first commit on the screen is gone', async () => {
    await show();
    reading.rows.see(0, 1);
    repository.run(['reset', '-q', '--hard', 'HEAD~1']);
    said.length = 0;
    host.change({ refs: true });
    await host.quiet();
    expect(last('place')).toEqual({ kind: 'place', graph: 2 });
    expect(reading.rows.shown()?.size()).toBe(1);
  });

  it('knows a remote that came just before another choice', async () => {
    await show();
    repository.run(['remote', 'add', 'late', '/nowhere']);
    host.change({ refs: true });
    reading.choose(request({ hidesTags: true }));
    await host.quiet();
    expect(last('refs')?.remotes).toEqual(['late']);
  });

  describe.each([
    ['another choice', () => reading.choose(request({ hidesTags: true }))],
    [
      'the page being hidden',
      () => {
        reading.setVisible(false);
        reading.setVisible(true);
      },
    ],
  ])('knows a branch that came before %s', (_, interrupt) => {
    const branches = () => last('refs')?.refs.branches.map(({ name }) => name);

    it('while the version of git was asked for', async () => {
      await show();
      const { version } = host.deps.runner;
      const held = Promise.withResolvers<void>();
      host.deps.runner.version = async () => {
        await held.promise;
        return version();
      };
      repository.run(['branch', 'late']);
      host.change({ refs: true });
      interrupt();
      held.resolve();
      await host.quiet();
      expect(branches()).toEqual(['late', 'main']);
    });

    it('right after git gave no version', async () => {
      await show();
      const { version } = host.deps.runner;
      host.deps.runner.version = async () => {
        host.deps.runner.version = version;
        void (async () => {
          // By then the read looks for the file of a commit-graph, which no microtask can end.
          for (let turn = 0; turn < 10; turn++) {
            await undefined;
          }
          interrupt();
        })();
        return { ok: false, error: { kind: 'git-missing' } };
      };
      repository.run(['branch', 'late']);
      host.change({ refs: true });
      await host.quiet();
      expect(branches()).toEqual(['late', 'main']);
    });
  });

  it('ends with the last of quick choices, and lists the references once for all', async () => {
    repository.run(['tag', 'v']);
    repository.run(['checkout', '-q', '-b', 'side', 'HEAD~1']);
    repository.write('c.txt', '1');
    repository.commit('Side');
    await show();
    host.called();
    said.length = 0;
    reading.choose(request({ onlyBranches: ['refs/heads/main'] }));
    reading.choose(request({ hidesTags: true }));
    reading.choose(request({ onlyBranches: ['refs/heads/side', 'gone'] }));
    await host.quiet();
    expect(host.called()).not.toContain('for-each-ref');
    expect(last('refs')).toMatchObject({
      ...{ missing: ['gone'], refs: { branches: [{ name: 'side' }] } },
    });
    expect(last('state')?.state).toMatchObject({ reading: 'whole', rows: 2 });
  });

  it('counts what is not committed again when that may be another, also while nothing else changed', async () => {
    await show();
    host.called();
    repository.write('b.txt', 'new');
    // It was counted a moment ago.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    host.looks.length = 0;
    reading.workChanged();
    // What a watch did not hear of is found as well.
    expect(host.looks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5_000);
    vi.useRealTimers();
    await host.quiet();
    expect(last('changes')?.changes.untracked).toBe(1);
    expect(host.called().filter((one) => LISTS.includes(one))).toEqual([]);
  });

  it('is told again without a call of git', async () => {
    await show();
    host.called();
    said.length = 0;
    reading.tellAgain();
    expect(kinds().toSorted()).toEqual([
      ...[
        'branches',
        'changes',
        'own',
        'place',
        'refs',
        'rows',
        'state',
        'undo',
      ],
    ]);
    await host.quiet();
    expect(host.called()).toEqual([]);
  });

  it('has no graph with the number of one of another repository', async () => {
    const other = createReading(
      ...([host.deps, repository.worktree(), request()] as const),
      () => {},
    );
    await show();
    other.setVisible(true);
    await host.quiet();
    const counts = [reading, other].map(({ rows }) => rows.shown()?.count);
    expect(counts).toEqual([1, 2]);
    other.dispose();
  });

  it('says that it could not be read, and is read once it can be', async () => {
    fs.renameSync(`${repository.root}/.git`, `${repository.root}/away`);
    await show();
    expect(last('state')?.state).toMatchObject({ reading: 'failed', rows: 0 });
    expect(last('state')?.state.error).toBeDefined();
    fs.renameSync(`${repository.root}/away`, `${repository.root}/.git`);
    reading.refresh();
    await host.quiet();
    expect(last('state')?.state).toEqual({
      ...{ reading: 'whole', rows: 2, isUnindexed: true },
    });
    // The rows of another git may be right or not, so it is asked nothing else.
    const { version } = host.deps.runner;
    host.deps.runner.version = async () => ({
      ok: false,
      error: { kind: 'version-unsupported', version: 'git version 2.30.0' },
    });
    host.called();
    reading.refresh();
    await host.quiet();
    expect(last('state')?.state).toMatchObject({
      ...{ reading: 'failed', error: 'version-unsupported' },
    });
    expect(host.called()).not.toContain('log');
    host.deps.runner.version = version;
    reading.setVisible(false);
    await show();
    expect(last('state')?.state.reading).toBe('whole');
  });

  it('is read again when the user comes back to one that could not be read', async () => {
    const { version } = host.deps.runner;
    host.deps.runner.version = async () => ({
      ok: false,
      error: { kind: 'git-missing' },
    });
    await show();
    expect(last('state')?.state.reading).toBe('failed');
    host.deps.runner.version = version;
    reading.workChanged();
    await host.quiet();
    expect(last('state')?.state.reading).toBe('whole');
    // A whole one is not.
    host.called();
    reading.workChanged();
    await host.quiet();
    expect(host.called()).not.toContain('rev-list');
  });

  it('goes on showing the whole graph when git fails, and is read again when it is seen again', async () => {
    await show();
    fs.renameSync(`${repository.root}/.git`, `${repository.root}/away`);
    host.change({ refs: true });
    await host.quiet();
    expect(last('state')).toMatchObject({
      ...{ graph: 1, state: { reading: 'failed', rows: 2 } },
    });
    fs.renameSync(`${repository.root}/away`, `${repository.root}/.git`);
    reading.setVisible(false);
    await show();
    expect(last('state')?.state).toMatchObject({ reading: 'whole', rows: 2 });
    // A watch ends with the folder, so another one follows it when that is back.
    const backs = [
      () => reading.refresh(),
      () => reading.workChanged(),
      () => {
        reading.setVisible(false);
        reading.setVisible(true);
      },
    ];
    for (const [at, back] of backs.entries()) {
      const [ended] = host.watches.values();
      fs.renameSync(`${repository.root}/.git`, `${repository.root}/away`);
      host.change({ refs: true, gone: true });
      await host.quiet();
      back();
      await host.quiet();
      expect(last('state')?.state.reading).toBe('failed');
      expect([...host.watches.values()]).toEqual([ended]);
      fs.renameSync(`${repository.root}/away`, `${repository.root}/.git`);
      // Nobody hears of what is done between the read and the watch.
      host.watching.onOpen = () => repository.run(['branch', `missed-${at}`]);
      back();
      await host.quiet();
      expect(last('state')?.state.reading, `way ${at}`).toBe('whole');
      expect(last('refs')?.refs.branches).toHaveLength(2 * at + 2);
      expect(host.watching.open).toBe(1);
      const [next] = host.watches.values();
      expect(next).not.toBe(ended);
      repository.run(['branch', `new-${at}`]);
      host.change({ refs: true });
      await host.quiet();
      expect(last('refs')?.refs.branches).toHaveLength(2 * at + 3);
    }
  });

  it('goes back to the whole graph when git fails while the rows come', async () => {
    // The first rows are told apart from the others only when they are many.
    addCommits(repository, 400, () => 'm');
    const real = testRunner();
    let fails = false;
    const failing = hostFixture({
      ...real,
      stream: async function* (wt, args, options) {
        yield* real.stream(wt, args, options);
        if (fails && LISTS.some((list) => args.includes(list))) {
          throw new GitRunError({ kind: 'spawn-failed', code: 'EIO' });
        }
      },
    });
    const other = createReading(
      ...([failing.deps, repository.worktree(), request()] as const),
      (message) => said.push(message),
    );
    other.setVisible(true);
    await failing.quiet();
    fails = true;
    repository.write('d.txt', '1');
    repository.commit('Three');
    failing.change({ refs: true, head: true });
    await failing.quiet();
    expect(said.filter(({ kind }) => kind === 'rows')).not.toHaveLength(1);
    expect([other.rows.shown()?.count, other.rows.shown()?.size()]).toEqual([
      ...[1, 402],
    ]);
    expect(last('state')).toMatchObject({
      ...{ graph: 1, state: { reading: 'failed', rows: 402 } },
    });
    other.dispose();
  });

  it('has the distance counted again once a shallow clone was deepened, at the same references', async () => {
    const clone = repository.adopt('shallow');
    const from = `file://${repository.root}`;
    repository.run(['clone', '-q', '--depth=1', from, clone.root]);
    repository.write('a.txt', '3');
    repository.commit('Three');
    clone.run(['fetch', '-q', '--depth=1', 'origin']);
    reading.dispose();
    const { deps } = host;
    reading = createReading(
      ...([
        deps,
        clone.worktree(),
        requestOf(clone.worktree(), FILTERS, FORM),
      ] as const),
      (message) => said.push(message),
    );
    await show();
    // The end of the clone hides what both have in common.
    expect(last('refs')).not.toHaveProperty('distance');
    clone.run(['fetch', '-q', '--unshallow', 'origin']);
    host.change({ shallow: true });
    await host.quiet();
    expect(last('refs')).toMatchObject({ distance: { ahead: 0, behind: 1 } });
  });

  it('keeps the newest distance, whichever is known first', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    let isFirst = true;
    const real = testRunner();
    const slow = hostFixture({
      ...real,
      run: async (wt, args, options) => {
        const read = await real.run(wt, args, options);
        if (isFirst && args.includes('--count')) {
          isFirst = false;
          await held;
        }
        return read;
      },
    });
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/o/main', 'HEAD~1']);
    repository.run(['branch', '-q', '-u', 'o/main']);
    const heard: HostMessage[] = [];
    const other = createReading(
      ...([slow.deps, repository.worktree(), request()] as const),
      (message) => heard.push(message),
    );
    const ahead = () =>
      heard.flatMap((one) => (one.kind === 'refs' ? [one] : [])).at(-1)
        ?.distance?.ahead;
    other.setVisible(true);
    await expect.poll(() => isFirst).toBe(false);
    repository.write('d.txt', '1');
    repository.commit('Three');
    slow.change({ refs: true, head: true });
    await expect.poll(ahead).toBe(2);
    release();
    await slow.quiet();
    expect(ahead()).toBe(2);
    other.dispose();
  });

  it('tells nothing more and watches nothing once it is over', async () => {
    reading.setVisible(true);
    await expect.poll(() => host.called().length).toBeGreaterThan(0);
    reading.dispose();
    said.length = 0;
    host.change({ refs: true });
    reading.refresh();
    await host.quiet();
    expect([kinds(), host.watches.size]).toEqual([[], 0]);
  });
});
