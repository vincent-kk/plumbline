// filid:contract AC-graph-data-rows
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GitRunner } from '@plumbline/tools/git';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { ROW_FLAG } from '../constants/rowFlag';
import { readGraphRows } from '../lib/rows/readGraphRows';
import type { GraphPiece, GraphSelection } from '../types/graphRows';
import { graphRowsOf } from './helpers/graphRowsOf';

const JAN_1 = Date.UTC(2026, 0, 1) / 1000;

describe('the rows of the graph', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
  });
  afterEach(() => repository.dispose());

  const read = async (
    selection: Partial<GraphSelection>,
    {
      from = repository,
      runner = testRunner(),
      signal = undefined as AbortSignal | undefined,
      reaching = undefined as string | undefined,
    } = {},
  ) => {
    const pieces: GraphPiece[] = [];
    const wt = from.worktree();
    const whole: GraphSelection = {
      ...{ starts: [], stashes: [], order: 'date', firstParentOnly: false },
      ...selection,
    };
    const take = (piece: GraphPiece) => void pieces.push(piece);
    const ended = await readGraphRows(runner, wt, whole, take, {
      ...{ signal, reaching },
    });
    return { ended, pieces, rows: graphRowsOf(pieces) };
  };
  const commit = (name: string, env = {}) => {
    repository.write(`${name}.txt`, name);
    return repository.commit(name, env);
  };
  /** One, then Side beside Main, then their merge. */
  const merged = () => {
    const one = commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    const side = commit('Side');
    repository.run(['checkout', '-q', 'main']);
    const main = commit('Main');
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '-m', 'Merge', 'side']);
    return { one, side, main, merge: repository.head() };
  };

  it('have their parents and whether they are a merge', async () => {
    const { one, side, main, merge } = merged();
    const { ended, pieces, rows } = await read({ starts: [merge] });
    expect(ended).toEqual({ ok: true, value: undefined });
    expect(rows).toEqual([
      { commit: merge, parents: [main, side], flags: ROW_FLAG.merge },
      { commit: main, parents: [one], flags: 0 },
      { commit: side, parents: [one], flags: 0 },
      { commit: one, parents: [], flags: 0 },
    ]);
    // The numbers follow the order in which commits are first named.
    expect([...(pieces[0]?.commits ?? [])]).toEqual([0, 1, 2, 3]);
    expect(pieces.map(({ idBytes }) => idBytes)).toEqual([20]);
  });

  it('follow only the first parents, and still say what is a merge', async () => {
    const { one, main, merge } = merged();
    const { rows } = await read({ starts: [merge], firstParentOnly: true });
    expect(
      rows.map(({ commit, parents, flags }) => [commit, parents, flags]),
    ).toEqual([
      [merge, [main], ROW_FLAG.merge],
      [main, [one], 0],
      [one, [], 0],
    ]);
  });

  it('are in each order, a parent after its children', async () => {
    const one = commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    // Written long ago, and committed now.
    const side = commit('Side', { GIT_AUTHOR_DATE: `${JAN_1 - 9000} +0000` });
    repository.run(['checkout', '-q', 'main']);
    const main = commit('Main');
    repository.run(['checkout', '-q', 'side']);
    const later = commit('Later');
    const starts = [main, later];
    const order = async (order: GraphSelection['order']) =>
      (await read({ starts, order })).rows.map(({ commit }) => commit);
    expect(await order('date')).toEqual([later, main, side, one]);
    expect(await order('author-date')).toEqual([later, main, side, one]);
    expect(await order('topology')).toEqual([later, side, main, one]);
    // The author's time of a commit decides only among those whose children are all shown.
    const beside = commit('Beside', {
      GIT_AUTHOR_DATE: `${JAN_1 + 100} +0000`,
    });
    const both = [main, beside];
    const by = async (order: GraphSelection['order']) =>
      (await read({ starts: both, order })).rows[0]?.commit;
    expect(await by('date')).toBe(beside);
    expect(await by('author-date')).toBe(main);
  });

  it('show a stash as one row on the commit it was made on', async () => {
    const one = commit('One');
    repository.write('One.txt', 'work');
    repository.write('new.txt', '');
    repository.tick();
    repository.run(['stash', 'push', '-q', '-u']);
    const stash = repository.text(['rev-parse', 'stash@{0}']);
    for (const firstParentOnly of [false, true]) {
      const { rows } = await read({
        ...{ starts: [one, stash], stashes: [stash], firstParentOnly },
      });
      expect(
        rows.map(({ commit, parents, flags }) => [commit, parents, flags]),
      ).toEqual([
        [stash, [one], ROW_FLAG.stash],
        [one, [], 0],
      ]);
    }
  });

  it('say where a shallow clone left the parents out', async () => {
    const { merge } = merged();
    const first = repository.sibling('shallow');
    const address = `file://${repository.root}`;
    repository.run(['clone', '-q', '--depth=2', address, first]);
    const { rows } = await read(
      { starts: [merge] },
      { from: repository.adopt('shallow') },
    );
    expect(rows.map(({ parents, flags }) => [parents.length, flags])).toEqual([
      [2, ROW_FLAG.merge],
      [0, ROW_FLAG.parentsMissing],
      [0, ROW_FLAG.parentsMissing],
    ]);
    // The first commit of a whole clone is one.
    const whole = await read({ starts: [merge] });
    expect(whole.rows.at(-1)?.flags).toBe(0);
  });

  it('come in pieces, a small one first', async () => {
    commit('One');
    const lines = Array.from({ length: 12_000 }, (_, n) => [
      'commit refs/heads/many',
      `mark :${n + 1}`,
      `committer A <a@x.invalid> ${JAN_1 + n} +0000`,
      'data 0',
      n === 0 ? '' : `from :${n}`,
      '',
    ]).flat();
    repository.run(['fast-import', '--quiet'], { input: lines.join('\n') });
    const starts = [repository.text(['rev-parse', 'many'])];
    const { pieces, rows } = await read({ starts });
    expect(rows).toHaveLength(12_000);
    const sizes = pieces.map(({ commits }) => commits.length);
    expect(sizes[0]).toBeGreaterThanOrEqual(300);
    expect(sizes[0]).toBeLessThan(3000);
    expect(sizes.length).toBeGreaterThan(1);
    expect(sizes.length).toBeLessThan(6);
    // One that has to have a commit goes on until some rows below it.
    const row = 5000;
    const reaching = rows[row]?.commit;
    const far = await read({ starts }, { reaching });
    expect(far.pieces[0]?.commits.length).toBeGreaterThanOrEqual(row + 100);
    expect(far.pieces.length).toBeGreaterThan(1);
    expect(far.rows).toEqual(rows);
    // What a piece holds can be handed to another thread.
    for (const { commits, newIds } of pieces) {
      expect(commits.buffer.byteLength).toBe(commits.byteLength);
      expect(newIds.buffer.byteLength).toBe(newIds.byteLength);
    }
  });

  it('are told by ids of 32 bytes where the repository has them', async () => {
    const root = repository.sibling('sha256');
    repository.run(['init', '-q', '--object-format=sha256', root]);
    const from = repository.adopt('sha256');
    from.write('a', '');
    const head = from.commit('One');
    const { pieces, rows } = await read({ starts: [head] }, { from });
    expect(rows.map(({ commit }) => commit)).toEqual([head]);
    expect(pieces[0]?.idBytes).toBe(32);
  });

  it('are none without a start, and git is not asked', async () => {
    commit('One');
    const { runner, calls } = countingRunner();
    const { ended, pieces, rows } = await read({}, { runner });
    expect(ended.ok).toBe(true);
    expect([pieces.length, rows.length, calls.length]).toEqual([1, 0, 0]);
  });

  it('begin at ids that git gets on its input, and at nothing else', async () => {
    const one = commit('One');
    const { runner, calls } = countingRunner();
    await read({ starts: [one] }, { runner });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.join(' ')).toContain('--stdin');
    expect(calls[0]?.join(' ')).not.toContain(one);
    for (const start of ['main', '--all', `${one}\n--all`, one.slice(0, 7)]) {
      await expect(read({ starts: [start] })).rejects.toThrow(TypeError);
    }
  });

  it('end with the failure of git, and with nothing more once cancelled', async () => {
    const one = commit('One');
    const lost = '1'.repeat(40);
    expect((await read({ starts: [lost] })).ended).toMatchObject({ ok: false });
    const stop = new AbortController();
    stop.abort();
    const { ended, pieces } = await read(
      { starts: [one] },
      { signal: stop.signal },
    );
    expect(ended).toEqual({ ok: false, error: { kind: 'cancelled' } });
    expect(pieces).toEqual([]);
    // Also when git had said more before it was stopped.
    const deaf = testRunner();
    const runner: GitRunner = {
      ...deaf,
      stream: (wt, args, options) =>
        deaf.stream(wt, args, { stdin: options?.stdin }),
    };
    expect((await read({ starts: [one] }, { runner })).pieces).toHaveLength(1);
    const late = await read({ starts: [one] }, { runner, signal: stop.signal });
    expect(late.pieces).toEqual([]);
  });
});
