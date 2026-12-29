// filid:contract AC-blame-view-store-overtaken
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameError } from '@plumbline/core/tools/blame-engine';
import { createActiveFetcher } from '../lib/documents/createActiveFetcher';
import { currentStatus } from '../lib/status/currentStatus';
import { answerOf } from '#vscode/__tests__/helpers/fakeDependencies';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { M, X, file, flush, keyed, setup } from './helpers/storeSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** An engine call that fails at once. */
const failing = (error: BlameError) => async () => ({ ok: false, error });

describe('work the document store overtakes or limits', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  it.each([
    ['HEAD moved', { head: true }, X, false],
    ['the shallow file changed', { shallow: true }, M, false],
    ['the grafts file changed', { grafts: true }, M, false],
    ['the document has unsaved text', { refs: true }, M, true],
  ])('restarts the running blame when %s', async (_, kinds, head, dirty) => {
    const { show, of, change, state } = setup();
    const a = file('a.txt');
    await show(a);
    if (dirty) {
      await a.type('x', [0, 0]);
    }
    const before = of('file').length;
    const running = of('file').at(-1);
    state.head = head;
    change(kinds);
    await flush();
    expect(running?.signal?.aborted).toBe(true);
    expect(
      of('file')
        .slice(before)
        .map((run) => run.head),
    ).toEqual([head]);
  });

  it('restarts a refresh that began at another HEAD than that of now, whose table is still there', async () => {
    const { show, of, change, state } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer(keyed);
    await flush();
    state.head = X;
    change({ refs: true });
    await flush();
    state.head = M;
    change({ refs: true });
    await flush();
    expect(of('file').map(({ head }) => head)).toEqual([M, X, M]);
    expect(of('file')[1]?.signal?.aborted).toBe(true);
  });

  it.each([
    ['fails', async () => ({ ok: false, error: { kind: 'killed' } })],
    ['throws', () => Promise.reject(new Error('EMFILE'))],
  ])('asks again for all when the read of HEAD %s', async (_, broken) => {
    const { deps, show, of, change } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer(answerOf(M, 2));
    await flush();
    const { readHead } = deps;
    let reads = 0;
    Object.assign(deps, {
      readHead: (...asked: Parameters<typeof readHead>) =>
        (reads += 1) === 1 ? broken() : readHead(...asked),
    });
    change({ refs: true });
    await flush();
    expect(of('file')).toHaveLength(2);
  });

  it('keeps a table by the mark of its file, and asks again when that cannot be read', async () => {
    const { deps, show, of, change } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer(keyed);
    await flush();
    change({ refs: true });
    await flush();
    expect(of('file')).toHaveLength(1);
    Object.assign(deps, { readFileMark: async () => undefined });
    for (const count of [2, 3]) {
      change({ refs: true });
      await flush();
      of('file').at(-1)?.answer(keyed);
      await flush();
      expect(of('file')).toHaveLength(count);
    }
  });

  it.each([
    ['its answer is not that of HEAD alone', answerOf(M, 2), 2],
    ['its answer is that of HEAD alone', keyed, 1],
  ])(
    'leaves a running blame alone, and blames once more or not when %s',
    async (_, given, runs) => {
      const { show, of, change, record } = setup();
      const a = file('a.txt');
      await show(a);
      // However many changes came, they are made good at once.
      for (let at = 0; at < 3; at++) {
        change({ refs: true });
        await flush();
      }
      expect(of('file')).toHaveLength(1);
      expect(of('file')[0]?.signal?.aborted).toBe(false);
      of('file')[0]?.answer(given);
      await flush();
      // What is there is shown meanwhile.
      expect(record(a)?.answer).toBe(given);
      expect(of('file')).toHaveLength(runs);
      of('file')[1]?.answer(given);
      await flush();
      expect(of('file')).toHaveLength(runs);
      expect(record(a)?.requestedAt).toBeUndefined();
    },
  );

  it('blames once more after a failure that a change of the references came before, and after a write', async () => {
    const { deps, show, of, change, record } = setup();
    const a = file('a.txt');
    await show(a);
    change({ refs: true });
    await flush();
    of('file')[0]?.fail({ kind: 'not-blameable' });
    await flush();
    expect(of('file')).toHaveLength(2);
    Object.assign(deps, { readFileMark: async () => 'written' });
    of('file')[1]?.answer({ ...keyed, pendingStore: true });
    await flush();
    // Its marks are for a file that is gone.
    expect(of('marks')).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('file')).toHaveLength(3);
    of('file')[2]?.answer(keyed);
    await flush();
    expect(of('file')).toHaveLength(3);
    expect(record(a)?.answer).toBe(keyed);
  });

  it('rests between the blames of a file that is written all the time, and blames it once more when that ends', async () => {
    const { deps, show, of, record } = setup();
    let written = 0;
    Object.assign(deps, { readFileMark: async () => `${written}` });
    const a = file('a.txt');
    await show(a);
    let answered = 0;
    /** A blame takes 40 ms, in which the file is written once more. */
    const pass = async (ms: number, isWritten: boolean) => {
      for (let at = 0; at < ms; at += 40) {
        const begun = of('file').length;
        written += isWritten ? 1 : 0;
        await vi.advanceTimersByTimeAsync(40);
        for (; answered < begun; answered++) {
          of('file')[answered]?.answer({ ...keyed });
        }
        await flush();
      }
    };
    await pass(5000, true);
    const during = of('file').length;
    expect(during).toBeGreaterThanOrEqual(4);
    expect(during).toBeLessThanOrEqual(6);
    // The last answer may be one of before the last write.
    await pass(2000, false);
    const after = of('file').length;
    expect(after - during).toBeLessThanOrEqual(2);
    expect(record(a)?.fileMark).toBe(`${written}`);
    await pass(5000, false);
    expect(of('file')).toHaveLength(after);
  });

  it('keeps to the time of a change that VS Code told of while the file was blamed, and ends with the document', async () => {
    const { deps, show, of } = setup();
    let written = 0;
    Object.assign(deps, { readFileMark: async () => `${(written += 1)}` });
    const [a, b] = [file('a.txt'), file('b.txt')];
    await show(a, b);
    await a.overwrite('one\nTWO\n');
    await b.overwrite('one\nTWO\n');
    of('file').forEach((run) => run.answer(keyed));
    await flush();
    await b.close();
    await vi.advanceTimersByTimeAsync(100);
    expect(of('file').map(({ path }) => path)).toEqual([
      ...['a.txt', 'b.txt', 'a.txt'],
    ]);
  });

  it('blames a written file at once when the references change before its time', async () => {
    const { deps, show, of, change } = setup();
    let written = 0;
    Object.assign(deps, { readFileMark: async () => `${(written += 1)}` });
    await show(file('a.txt'));
    of('file')[0]?.fail({ kind: 'not-blameable' });
    await flush();
    change({ refs: true });
    await flush();
    expect(of('file')).toHaveLength(2);
  });

  it('waits no longer for the next blame of a written file once it is closed or asked for', async () => {
    const { deps, store, show, of } = setup();
    let written = 0;
    Object.assign(deps, { readFileMark: async () => `${(written += 1)}` });
    const [a, b] = [file('a.txt'), file('b.txt')];
    await show(a, b);
    of('file').forEach((run) => run.answer(keyed));
    await flush();
    Object.assign(deps, { readFileMark: async () => 'at rest' });
    await a.close();
    void store.refresh(b);
    await flush();
    of('file')[2]?.answer(keyed);
    await vi.advanceTimersByTimeAsync(5000);
    expect(of('file').map(({ path }) => path)).toEqual([
      ...['a.txt', 'b.txt', 'b.txt'],
    ]);
  });

  it('blames again when the file was written while only the marks of its answer are read', async () => {
    const { deps, show, of, change } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer({ ...keyed, pendingStore: true });
    await flush();
    expect(of('marks')).toHaveLength(1);
    Object.assign(deps, { readFileMark: async () => 'written' });
    change({ refs: true });
    await flush();
    expect(of('file')).toHaveLength(2);
  });

  it('blames at once after news of the references when a write took the table while only its marks are read', async () => {
    const { show, of, change, record } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer({ ...keyed, pendingStore: true });
    await flush();
    expect(of('marks')).toHaveLength(1);
    // No table can follow it, and its own blame waits for a while.
    await a.overwrite('three\nfour\n');
    expect(record(a)?.answer).toBeUndefined();
    expect(of('file')).toHaveLength(1);
    change({ refs: true });
    await flush();
    expect(of('file')).toHaveLength(2);
    of('file')[1]?.answer(keyed);
    await vi.advanceTimersByTimeAsync(5000);
    expect(of('file')).toHaveLength(2);
    expect(record(a)?.answer).toBe(keyed);
  });

  it('tells nothing of a document that was closed while the mark of its file was read again', async () => {
    const { deps, drawn, show, of, record } = setup();
    const a = file('a.txt');
    await show(a);
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => (release = done));
    Object.assign(deps, { readFileMark: () => held });
    of('file')[0]?.answer(keyed);
    await flush();
    await a.close();
    drawn.length = 0;
    release();
    await flush();
    expect([drawn, record(a), of('file').length]).toEqual([[], undefined, 1]);
  });

  it('starts no blame once it was overtaken while the mark of the file was read', async () => {
    const { deps, store, show, of } = setup();
    const { readFileMark } = deps;
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => (release = done));
    Object.assign(deps, { readFileMark: () => held });
    const a = file('a.txt');
    await show(a);
    Object.assign(deps, { readFileMark });
    void store.refresh(a);
    await flush();
    release();
    await flush();
    expect(of('file')).toHaveLength(1);
    expect(of('file')[0]?.signal?.aborted).toBe(false);
  });

  it('runs at most two marks runs at once', async () => {
    const { show, of } = setup();
    const documents = ['a', 'b', 'c'].map((n) => file(n));
    await show(...documents);
    of('file').forEach((run) =>
      run.answer({ ...answerOf(M, 2), pendingStore: true }),
    );
    await flush();
    expect(of('marks')).toHaveLength(2);
  });

  it('runs at most two rechecks at once', async () => {
    const { show, of } = setup();
    const documents = ['a', 'b', 'c'].map((n) => file(n));
    await show(...documents);
    of('file').forEach((run) => run.answer(answerOf(M, 2, 'cache')));
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('recheck')).toHaveLength(2);
  });

  it('stops the running blame when the refresh that replaces it finds no git', async () => {
    const { deps, store, show, of } = setup();
    const a = file('a.txt');
    await show(a);
    Object.assign(deps, {
      checkGit: async () => ({ ok: false, error: { kind: 'git-missing' } }),
    });
    void store.refresh(a);
    await flush();
    expect(of('file')[0]?.signal?.aborted).toBe(true);
  });

  it('starts no blame from a refresh that a newer one overtook', async () => {
    const { deps, store, show, of } = setup();
    const a = file('a.txt');
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { readHead } = deps;
    Object.assign(deps, {
      readHead: async (wt: Parameters<typeof readHead>[0]) => {
        await held;
        return readHead(wt);
      },
    });
    await show(a);
    Object.assign(deps, { readHead });
    void store.refresh(a);
    await flush();
    release();
    await flush();
    expect(of('file')).toHaveLength(1);
    expect(of('file')[0]?.signal?.aborted).toBe(false);
  });

  it('starts no work for a document closed while HEAD is read', async () => {
    const { show, of, change, state, record } = setup();
    const a = file('a.txt');
    await show(a);
    state.head = X;
    change({ head: true });
    await a.close();
    await flush();
    expect(record(a)).toBeUndefined();
    expect(of('file')).toHaveLength(1);
  });

  it('rechecks at the new HEAD when HEAD moves before the first recheck started', async () => {
    const { show, of, change, state } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer(answerOf(M, 2, 'cache'));
    await vi.advanceTimersByTimeAsync(500);
    state.head = X;
    change({ head: true });
    await flush();
    of('file')[1]?.answer(answerOf(X, 2, 'cache'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('recheck').map((run) => run.head)).toEqual([X]);
  });

  it('watches a worktree before it reads HEAD', async () => {
    const { deps, show } = setup();
    const order: string[] = [];
    const { watch, readHead } = deps;
    Object.assign(deps, {
      watch: (...args: Parameters<typeof watch>) => {
        order.push('watch');
        return watch(...args);
      },
      readHead: (...args: Parameters<typeof readHead>) => {
        order.push('readHead');
        return readHead(...args);
      },
    });
    await show(file('a.txt'));
    expect(order).toEqual(['watch', 'readHead']);
  });

  it('says that it fetches until the fetch ends, whatever refreshes the document', async () => {
    const { deps, records, store, show, of, change, record } = setup();
    const { blameFile, fetchAndBlame } = deps.engine;
    const deferred = async () =>
      ({ ok: false, error: { kind: 'deferred-partial-clone' } }) as const;
    Object.assign(deps.engine, { blameFile: deferred });
    const a = file('a.txt');
    await show(a);
    const status = () => record(a)?.status?.text;
    expect(status()).toBe('Blame deferred');
    const { fetch } = createActiveFetcher(
      ...([deps, records, store.refresh, () => undefined] as const),
    );
    Object.assign(vscode.workspace, { textDocuments: [a] });
    let fetching = fetch(a.uri.toString());
    await show(a);
    expect(status()).toBe('Fetching blame data');
    change({ shallow: true });
    await flush();
    expect(status()).toBe('Fetching blame data');
    // The answer is for a commit that is not checked out any more, and the present one needs a fetch too.
    of('file').at(-1)?.answer(answerOf(M, 2));
    await fetching;
    expect(status()).toBe('Blame deferred');
    const failed = { kind: 'fetch-failed', reason: 'network' };
    Object.assign(deps.engine, {
      fetchAndBlame: async () => ({ ok: false, error: failed }),
    });
    await fetch(a.uri.toString());
    expect(status()).toBe('Blame fetch failed');
    await show(a);
    expect(status()).toBe('Blame deferred');
    Object.assign(deps.engine, { fetchAndBlame: () => Promise.reject() });
    await fetch(a.uri.toString());
    expect(status()).toBe('Blame fetch failed');
    await show(a);
    expect(status()).toBe('Blame deferred');
    Object.assign(deps.engine, { blameFile, fetchAndBlame });
    fetching = fetch(a.uri.toString());
    const asked = of('file').at(-1);
    // What another commit has already is shown at once.
    await show(a);
    of('file').at(-1)?.answer(answerOf(M, 2));
    await flush();
    expect(status()).toBeUndefined();
    asked?.answer(answerOf(M, 2));
    await flush();
    of('file').at(-1)?.answer(answerOf(M, 2));
    await fetching;
    expect([status(), record(a)?.answer?.source]).toEqual([undefined, 'git']);
  });

  it('refreshes on a reference change after a blame that threw', async () => {
    const { deps, drawn, show, of, change, record } = setup();
    const { blameFile } = deps.engine;
    const logged: string[] = [];
    Object.assign(deps, { log: (line: string) => logged.push(line) });
    Object.assign(deps.engine, {
      blameFile: async () => {
        throw Object.assign(new Error('/home/me/.git/shallow'), {
          code: 'EACCES',
        });
      },
    });
    const a = file('a.txt');
    await show(a);
    // Nothing is waited for any more, and the log has no path.
    expect(currentStatus(record(a))).toMatchObject({
      ...{ isWait: false, text: { text: 'Blame failed' } },
    });
    expect(drawn.at(-1)).toBe(a);
    expect(record(a)?.isSettled).toBe(true);
    expect(logged).toEqual(['blame failed (EACCES)']);
    expect(vi.getTimerCount()).toBe(0);
    Object.assign(deps.engine, { blameFile });
    change({ refs: true });
    await flush();
    expect(of('file')).toHaveLength(1);
  });

  it('keeps what a newer refresh found when the older one throws late', async () => {
    const { deps, show, store, of, record } = setup();
    const { blameFile } = deps.engine;
    let fail: () => void = () => undefined;
    const late = new Promise<never>((_, reject) => (fail = () => reject()));
    // It hears of no signal, as a program that hangs.
    Object.assign(deps.engine, { blameFile: () => late });
    const a = file('a.txt');
    await show(a);
    Object.assign(deps.engine, { blameFile });
    void store.refresh(a);
    await flush();
    of('file')[0]?.answer(answerOf(M, 2));
    await flush();
    fail();
    await flush();
    expect(record(a)?.answer).toBeDefined();
  });

  it.each([
    ['is stopped', { blameFile: failing({ kind: 'killed', signal: 'KILL' }) }],
    ['finds no history', { blameFile: failing({ kind: 'not-blameable' }) }],
  ] as const)(
    'asks again when a file is shown again whose git %s',
    async (_, broken) => {
      const { deps, show, of, record } = setup();
      const { blameFile } = deps.engine;
      Object.assign(deps.engine, broken);
      const a = file('a.txt');
      await show(a);
      expect(record(a)?.answer).toBeUndefined();
      Object.assign(deps.engine, { blameFile });
      await show(a);
      expect(of('file')).toHaveLength(1);
      // One that runs is not started again.
      await show(a);
      expect(of('file')).toHaveLength(1);
      of('file')[0]?.answer(answerOf(M, 2));
      await flush();
      expect(record(a)?.answer).toBeDefined();
      await show(a);
      expect(of('file')).toHaveLength(1);
    },
  );

  it('asks again when a file is shown again that was in no repository', async () => {
    const { deps, show, of } = setup();
    const { locate } = deps.locator;
    let asked = 0;
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => (release = done));
    Object.assign(deps.locator, {
      locate: async () => {
        asked += 1;
        await held;
        return { ok: true, value: undefined };
      },
    });
    const a = file('a.txt');
    await show(a);
    // Nothing is known yet, and another question would not be answered sooner.
    await show(a);
    expect(asked).toBe(1);
    release();
    await flush();
    Object.assign(deps.locator, { locate });
    await show(a);
    expect(of('file')).toHaveLength(1);
  });

  it.each(['locate', 'readHead'] as const)(
    'says that it waits while %s hangs, and ends that with the document',
    async (name) => {
      const { deps, drawn, show, store, records, of } = setup();
      const signals: (AbortSignal | undefined)[] = [];
      const hang = (_: unknown, signal?: AbortSignal) => {
        signals.push(signal);
        return new Promise<never>(() => undefined);
      };
      Object.assign(name === 'locate' ? deps.locator : deps, { [name]: hang });
      const a = file('a.txt');
      await show(a);
      drawn.length = 0;
      await vi.advanceTimersByTimeAsync(300);
      expect(drawn).toEqual([a]);
      const record = records.get(a.uri.toString());
      expect(currentStatus(record)).toMatchObject({
        ...{ isWait: true, text: { text: 'Loading blame' } },
      });
      expect(signals.map((signal) => signal?.aborted)).toEqual([false]);
      store.close(a);
      expect(signals[0]?.aborted).toBe(true);
      expect(of('file')).toEqual([]);
      const b = file('b.txt');
      await show(b);
      store.close(b);
      await vi.advanceTimersByTimeAsync(300);
      expect(drawn).toEqual([a]);
    },
  );

  it('ends the wait when a read before the blame throws', async () => {
    const { deps, show, record } = setup();
    Object.assign(deps, {
      readHead: async () => {
        throw new TypeError('/home/me');
      },
    });
    const a = file('a.txt');
    await show(a);
    expect(currentStatus(record(a))?.text.text).toBe('Blame failed');
    expect(record(a)?.file).toBeDefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
