// filid:contract AC-graph-data-meanwhile
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { GitRunner } from '@plumbline/tools/git';
import { NOTHING, readerFixture } from './helpers/readerFixture';

describe('a graph that changes while it is read', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());
  const setUp = (from: GitRunner) => readerFixture(repository, from);

  it('tells the references it reads before a change makes it read them again', async () => {
    const inner = testRunner();
    let waits: (() => void)[] = [];
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) => {
        if (args[0] === 'for-each-ref') {
          await new Promise<void>((done) => waits.push(done));
        }
        return inner.run(wt, args, options);
      },
    };
    const { reader, request, told } = setUp(runner);
    const change = { ...NOTHING, refs: true };
    repository.run(['tag', 'v']);
    const first = reader.read(request);
    // The second waits for the first, and the third takes its place.
    const others = [change, change].map((one) => reader.read(request, one));
    const filtered = { ...request, choice: { hidesTags: true } };
    const last = reader.read(filtered, NOTHING);
    expect(waits).toHaveLength(1);
    waits.shift()?.();
    expect((await first).ok).toBe(true);
    // As the newest request wants them.
    expect(told.refs.map(({ refs }) => refs.tags)).toEqual([[]]);
    await expect.poll(() => waits.length).toBe(1);
    waits.shift()?.();
    const ended = await Promise.all([...others, last]);
    expect(ended.map(({ ok }) => ok)).toEqual([false, false, true]);
    expect(waits).toEqual([]);
    // Nothing is uncertain now, so that a filter alone does not read them again.
    waits = [];
    const slow = reader.read(request, change);
    const beside = reader.read(filtered, NOTHING);
    waits.shift()?.();
    expect([(await slow).ok, (await beside).ok]).toEqual([true, true]);
    expect(waits).toEqual([]);
  });

  /** A runner whose first stream waits, until it is ended or `go` is called. */
  const waiting = () => {
    const inner = testRunner();
    let go = () => {};
    let start = () => {};
    const started = new Promise<void>((done) => (start = done));
    const gone = new Promise<void>((done) => (go = done));
    let isFirst = true;
    const runner: GitRunner = {
      ...inner,
      stream: async function* (wt, args, options) {
        if (isFirst) {
          isFirst = false;
          options?.signal?.addEventListener('abort', () => go());
          start();
          await gone;
        }
        yield* inner.stream(wt, args, options);
      },
    };
    return { runner, started, go: () => go() };
  };

  it('can be read again after it was ended among its references', async () => {
    const { reader, request, told } = setUp(testRunner());
    const first = reader.read(request);
    reader.dispose();
    const second = reader.read(request, NOTHING);
    expect(await first).toMatchObject({ error: { kind: 'cancelled' } });
    expect((await second).ok).toBe(true);
    expect(told.refs).toHaveLength(1);
  });

  it('goes on with its rows while a change leaves the starts as they are', async () => {
    const { runner, started, go } = waiting();
    const { reader, read, request, told } = setUp(runner);
    const first = reader.read(request);
    await started;
    repository.run(['branch', 'beside']);
    const second = reader.read(request, { ...NOTHING, refs: true });
    await expect.poll(() => told.refs.length).toBe(2);
    go();
    expect([(await first).ok, (await second).ok]).toEqual([true, true]);
    expect(told.pieces).toHaveLength(1);
    expect((await read({}, NOTHING)).pieces).toBe(0);
  });

  it('ends rows in another order at once, before its references are read', async () => {
    const { runner, started } = waiting();
    let isHeld = false;
    const waits: (() => void)[] = [];
    const held: GitRunner = {
      ...runner,
      run: async (wt, args, options) => {
        if (isHeld) {
          await new Promise<void>((done) => waits.push(done));
        }
        return runner.run(wt, args, options);
      },
    };
    const { reader, request, told } = setUp(held);
    const first = reader.read(request);
    await started;
    isHeld = true;
    const change = { ...NOTHING, refs: true };
    const second = reader.read({ ...request, order: 'topology' }, change);
    expect(await first).toMatchObject({ error: { kind: 'cancelled' } });
    expect(told.pieces).toEqual([]);
    isHeld = false;
    waits.forEach((go) => go());
    expect((await second).ok).toBe(true);
    expect(told.pieces).toHaveLength(1);
  });

  it('ends the references of another worktree at once', async () => {
    const inner = testRunner();
    let ended = 0;
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) => {
        if (wt.root !== repository.root) {
          return inner.run(wt, args, options);
        }
        await new Promise<void>((done) =>
          options?.signal?.addEventListener('abort', () => done()),
        );
        ended += 1;
        return { ok: false, error: { kind: 'cancelled' } };
      },
    };
    const { reader, request, told } = setUp(runner);
    const first = reader.read(request);
    const root = repository.sibling('copy');
    fs.cpSync(repository.root, root, { recursive: true });
    const worktree = repository.adopt('copy').worktree();
    const second = reader.read({ ...request, worktree }, NOTHING);
    expect((await second).ok).toBe(true);
    expect([(await first).ok, ended]).toEqual([false, 2]);
    expect(told.refs).toHaveLength(1);
  });

  it.each([
    ['other starts', { refs: true }],
    ['a cut history', { shallow: true }],
  ])('ends its rows and begins again for %s', async (_, change) => {
    const { runner, started } = waiting();
    const { reader, request, told } = setUp(runner);
    const first = reader.read(request);
    await started;
    repository.write('a.txt', '2');
    repository.commit('Two');
    const second = reader.read(request, { ...NOTHING, ...change });
    expect(await first).toMatchObject({ error: { kind: 'cancelled' } });
    expect((await second).ok).toBe(true);
    expect(told.pieces.map(({ firstRow }) => firstRow)).toEqual([0]);
  });
});
