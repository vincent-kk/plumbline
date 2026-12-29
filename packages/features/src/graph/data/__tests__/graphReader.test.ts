// filid:contract AC-graph-data-reader
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { GitRunError, type GitRunner } from '@plumbline/tools/git';
import { createGraphReader } from '../lib/reader/createGraphReader';
import { NOTHING, readerFixture } from './helpers/readerFixture';

describe('a graph that is kept up to date', () => {
  let repository: TestRepository;
  let one: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
  });
  afterEach(() => repository.dispose());

  const setUp = (from?: GitRunner, heard?: () => void) =>
    readerFixture(repository, from, heard);
  const REFS = ['for-each-ref', 'config'];
  const ALL = [...REFS, 'rev-list'];

  it('is read whole at first', async () => {
    const { ended, calls, refs, rows } = await setUp().read();
    expect(ended).toEqual({ ok: true, value: undefined });
    expect([calls, refs, rows]).toEqual([
      [...REFS, 'log', 'rev-list'],
      ...[[['main']], [one]],
    ]);
  });

  it('reads the commits again only when it begins somewhere else', async () => {
    const { read } = setUp();
    await read();
    const refsChange = { ...NOTHING, refs: true };
    const same = await read({}, refsChange);
    expect([same.calls, same.refs, same.pieces]).toEqual([REFS, [], 0]);
    repository.run(['branch', 'beside']);
    const named = await read({}, refsChange);
    expect([named.calls, named.refs, named.pieces]).toEqual([
      REFS,
      [['beside', 'main']],
      0,
    ]);
    repository.write('a.txt', '2');
    const two = repository.commit('Two');
    const moved = await read({}, { ...NOTHING, head: true });
    expect([moved.calls, moved.rows]).toEqual([ALL, [two, one]]);
  });

  it('tells all references once for each time they were read, also when the choice leaves the same', async () => {
    repository.run(['branch', 'beside']);
    const { read, told } = setUp();
    const only = { choice: { onlyBranches: ['refs/heads/main'] } };
    const found = () =>
      told.found
        .splice(0)
        .map(({ branches }) => branches.map(({ name }) => name));
    await read(only);
    expect(found()).toEqual([['beside', 'main']]);
    await read({}, NOTHING);
    await read(only, NOTHING);
    expect(found()).toEqual([]);
    repository.run(['branch', '-m', 'beside', 'renamed']);
    const { refs } = await read(only, { ...NOTHING, refs: true });
    expect([refs, found()]).toEqual([[], [['main', 'renamed']]]);
  });

  it('does not read them again when only the order of the names differs', async () => {
    repository.run(['branch', 'a']);
    repository.run(['checkout', '-q', '-b', 'b']);
    repository.write('a.txt', 'b');
    repository.commit('B');
    repository.run(['checkout', '-q', '--detach', one]);
    repository.write('a.txt', 'here');
    repository.commit('Here');
    const { read } = setUp();
    await read();
    repository.run(['branch', '-m', 'a', 'z']);
    repository.run(['branch', '-D', 'main']);
    const { calls } = await read({}, { ...NOTHING, refs: true });
    expect(calls).not.toContain('rev-list');
  });

  it('asks git nothing when the change is about nothing it shows', async () => {
    const { read } = setUp();
    await read();
    const { calls, refs, pieces } = await read({}, NOTHING);
    expect([calls, refs, pieces]).toEqual([[], [], 0]);
  });

  it('is read for another request although nothing changed', async () => {
    const { read } = setUp();
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('a.txt', '2');
    const two = repository.commit('Two');
    repository.run(['checkout', '-q', 'main']);
    expect((await read()).rows).toEqual([two, one]);
    const hidden = { choice: { hidesLocalBranches: true } };
    const less = await read(hidden, NOTHING);
    expect([less.refs, less.rows]).toEqual([[['main']], [one]]);
    for (const other of [
      { order: 'topology' },
      { firstParentOnly: true },
    ] as const) {
      expect((await read({ ...hidden, ...other }, NOTHING)).rows).toEqual([
        one,
      ]);
    }
  });

  it('is read again when the history was cut elsewhere', async () => {
    const { read } = setUp();
    await read();
    const shallow = path.join(repository.root, '.git/shallow');
    fs.writeFileSync(shallow, `${one}\n`);
    for (const change of [{ shallow: true }, { grafts: true }]) {
      const { calls, rows } = await read({}, { ...NOTHING, ...change });
      expect([calls, rows]).toEqual([['rev-list'], [one]]);
    }
  });

  it('tells an empty graph', async () => {
    const { read } = setUp();
    await read();
    repository.run(['checkout', '-q', '--orphan', 'empty']);
    repository.run(['branch', '-q', '-D', 'main']);
    const { ended, refs, rows, pieces } = await read(
      {},
      { ...NOTHING, refs: true },
    );
    expect([ended.ok, refs, rows, pieces]).toEqual([true, [[]], [], 1]);
  });

  it('ends the read before, which tells nothing more and does not count as read', async () => {
    const { reader, told } = setUp();
    const worktree = repository.worktree();
    const request = {
      worktree,
      choice: {},
      order: 'date',
      firstParentOnly: false,
    } as const;
    const before = reader.read(request);
    const after = reader.read(request);
    expect(await before).toEqual({ ok: false, error: { kind: 'cancelled' } });
    expect((await after).ok).toBe(true);
    expect([told.refs.length, told.pieces.length]).toEqual([1, 1]);
    const last = reader.read({ ...request, order: 'topology' });
    reader.dispose();
    expect((await last).ok).toBe(false);
    expect([told.refs.length, told.pieces.length]).toEqual([1, 1]);
  });

  it('tells nothing of a read that ended although git went on', async () => {
    const runner = testRunner();
    const deaf: GitRunner = {
      ...runner,
      run: (wt, args) => runner.run(wt, args),
    };
    const { reader, read, told } = setUp(deaf);
    const worktree = repository.worktree();
    const request = {
      ...{ worktree, choice: {}, firstParentOnly: false },
      order: 'date',
    } as const;
    const before = reader.read(request);
    reader.dispose();
    expect(await before).toMatchObject({ error: { kind: 'cancelled' } });
    expect(told.refs).toEqual([]);
    expect((await read()).rows).toEqual([one]);
  });

  it('is read again after a read that was ended among its rows', async () => {
    let hear = () => {};
    const { reader, read } = setUp(testRunner(), () => hear());
    await read();
    hear = () => reader.dispose();
    const other = await read({ order: 'topology' }, NOTHING);
    expect(other.ended.ok).toBe(false);
    hear = () => {};
    expect((await read({}, NOTHING)).rows).toEqual([one]);
  });

  it('reads its rows again after the listener failed on them', async () => {
    let hear = () => {};
    const { read } = setUp(testRunner(), () => hear());
    hear = () => {
      throw new Error('broken view');
    };
    await expect(read()).rejects.toThrow('broken view');
    hear = () => {};
    expect((await read({}, NOTHING)).rows).toEqual([one]);
  });

  it('tells no rows when it is disposed while it tells the references', async () => {
    const pieces: unknown[] = [];
    const reader = createGraphReader(
      { runner: testRunner(), nowSeconds: () => 0 },
      {
        onRefs: () => reader.dispose(),
        onFound: () => pieces.push('all references'),
        onPiece: (one) => pieces.push(one),
      },
    );
    const { request } = setUp();
    expect(await reader.read(request)).toMatchObject({
      error: { kind: 'cancelled' },
    });
    expect(pieces).toEqual([]);
  });

  it('is read again after a call that could not even be made', async () => {
    const inner = testRunner();
    let throws = true;
    const { read } = setUp({
      ...inner,
      run: async (...call) => {
        if (throws) {
          throw new TypeError('not a call');
        }
        return inner.run(...call);
      },
    });
    await expect(read()).rejects.toThrow('not a call');
    throws = false;
    expect((await read({}, NOTHING)).rows).toEqual([one]);
  });

  it('has a row for each stash', async () => {
    repository.write('a.txt', 'kept');
    repository.run(['stash', 'push', '-q']);
    const { rows } = await setUp().read();
    expect(rows).toEqual([repository.text(['rev-parse', 'refs/stash']), one]);
  });

  it('is told whole for another worktree, also when it is the same there', async () => {
    const { read } = setUp();
    await read();
    const root = repository.sibling('copy');
    fs.cpSync(repository.root, root, { recursive: true });
    const worktree = repository.adopt('copy').worktree();
    const copy = await read({ worktree }, NOTHING);
    expect([copy.calls, copy.refs, copy.rows]).toEqual([
      ALL,
      [['main']],
      [one],
    ]);
  });

  it('is read anew after a failure', async () => {
    const runner = testRunner();
    let fails = true;
    const { read } = setUp({
      ...runner,
      stream: async function* (...call) {
        if (fails) {
          throw new GitRunError({ kind: 'cancelled' });
        }
        yield* runner.stream(...call);
      },
    });
    expect((await read()).ended.ok).toBe(false);
    fails = false;
    expect((await read({}, NOTHING)).rows).toEqual([one]);
    // Also when the references could not be read.
    const worktree = {
      ...repository.worktree(),
      root: repository.sibling('no'),
    };
    const lost = await read({ worktree }, { ...NOTHING, refs: true });
    expect(lost.ended.ok).toBe(false);
    expect((await read({}, { ...NOTHING, shallow: true })).rows).toEqual([one]);
  });
});
