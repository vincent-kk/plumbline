// filid:contract AC-blame-view-store
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answerOf } from '#vscode/__tests__/helpers/fakeDependencies';
import type { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { file, flush, keyed, M, setup, X } from './helpers/storeSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('the document store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  it('looks for the repository while git is asked for its version', async () => {
    const { deps, show, of } = setup();
    const { locator } = deps;
    let isLocating = false;
    let answer: () => void = () => undefined;
    const asked = new Promise<void>((resolve) => (answer = resolve));
    Object.assign(deps, {
      checkGit: async () => {
        await asked;
        return { ok: true, value: '2.56.1' };
      },
      locator: {
        ...locator,
        locate: (...what: Parameters<typeof locator.locate>) => {
          isLocating = true;
          return locator.locate(...what);
        },
      },
    });
    await show(file('a.txt'));
    expect(isLocating).toBe(true);
    expect(of('file')).toHaveLength(0);
    answer();
    await flush();
    expect(of('file')).toHaveLength(1);
  });

  it('tells that git is missing also when the search for the repository throws', async () => {
    const { deps, show, record } = setup();
    const unheard = vi.fn();
    process.on('unhandledRejection', unheard);
    Object.assign(deps, {
      checkGit: async () => ({ ok: false, error: { kind: 'git-missing' } }),
      locator: {
        ...deps.locator,
        locate: () => Promise.reject(new Error('no answer')),
      },
    });
    const a = file('a.txt');
    await show(a);
    vi.useRealTimers();
    // Node tells of a rejection that nobody heard only after the microtasks.
    await new Promise((done) => setTimeout(done, 10));
    process.off('unhandledRejection', unheard);
    expect(record(a)?.status).toBeDefined();
    expect(unheard).not.toHaveBeenCalled();
  });

  it('stops the running blame of a closed document', async () => {
    const { show, of } = setup();
    const a = file('a.txt');
    await show(a);
    expect(of('file')[0]?.signal?.aborted).toBe(false);
    await a.close();
    expect(of('file')[0]?.signal?.aborted).toBe(true);
  });

  it('stops the marks run, the recheck and the unsaved text blame of closed documents', async () => {
    const { show, of } = setup();
    const [marked, cached, edited] = ['m', 'c', 'e'].map((n) => file(n));
    await show(marked!, cached!, edited!);
    of('file')[0]?.answer({ ...answerOf(M, 2), pendingStore: true });
    of('file')[1]?.answer(answerOf(M, 2, 'cache'));
    of('file')[2]?.answer(answerOf(M, 2));
    await flush();
    await edited!.type('top\n', [0, 0]);
    await vi.advanceTimersByTimeAsync(1000);
    const runs = ['marks', 'recheck', 'contents'].map((kind) => of(kind)[0]);
    expect(runs.map((run) => run?.signal?.aborted)).toEqual([
      false,
      false,
      false,
    ]);
    await Promise.all([marked!, cached!, edited!].map((one) => one.close()));
    expect(runs.map((run) => run?.signal?.aborted)).toEqual([true, true, true]);
  });

  it('cancels a stale unsaved text blame when a newer change arrives', async () => {
    const { show, of } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer(answerOf(M, 2));
    await flush();
    await a.type('x\n', [0, 0]);
    await vi.advanceTimersByTimeAsync(1000);
    await a.type('y\n', [0, 0]);
    expect(of('contents')[0]?.signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('contents')).toHaveLength(2);
  });

  it('rechecks a file opened again at a HEAD that left and came back while it was closed', async () => {
    const { show, of, state } = setup();
    const [a, b] = [file('a.txt'), file('b.txt')];
    const openCached = async (document: FakeDocument) => {
      await show(document);
      of('file')
        .at(-1)
        ?.answer(answerOf(M, 2, 'cache'));
      await vi.advanceTimersByTimeAsync(1000);
    };
    await openCached(a);
    of('recheck')[0]?.rechecked(false);
    await a.close();
    state.head = X;
    await openCached(b);
    await b.close();
    state.head = M;
    await openCached(a);
    expect(of('recheck').filter((call) => call.path === 'a.txt')).toHaveLength(
      2,
    );
  });

  it('rechecks again at the same HEAD after a shallow and after a grafts change', async () => {
    const { show, of, change } = setup();
    const answerCached = async () => {
      of('file')
        .at(-1)
        ?.answer(answerOf(M, 2, 'cache'));
      await vi.advanceTimersByTimeAsync(1000);
      of('recheck').at(-1)?.rechecked(false);
    };
    await show(file('a.txt'));
    await answerCached();
    const counts = [of('recheck').length];
    for (const kind of ['shallow', 'grafts']) {
      change({ [kind]: true });
      await flush();
      await answerCached();
      counts.push(of('recheck').length);
    }
    expect(counts).toEqual([1, 2, 3]);
  });

  it('keeps two hidden blames while the active document makes its line marks', async () => {
    const { show, of } = setup();
    const [a, b, active] = ['a', 'b', 'c'].map((n) => file(n));
    await show(a!, b!);
    await show(active!);
    of('file')[2]?.answer({ ...answerOf(M, 2), pendingStore: true });
    await flush();
    expect(of('marks')).toHaveLength(1);
    expect(of('file').map((run) => run.signal?.aborted)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('holds a recheck until a blame slot is free', async () => {
    const { show, of } = setup();
    const documents = ['a', 'b', 'c', 'd'].map((n) => file(n));
    await show(documents[0]!);
    of('file')[0]?.answer(answerOf(M, 2, 'cache'));
    await flush();
    await show(...documents);
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('file')).toHaveLength(4);
    expect(of('recheck')).toHaveLength(0);
    of('file')[1]?.answer(answerOf(M, 2));
    await flush();
    expect(of('recheck')).toHaveLength(1);
  });

  it('keeps the running blame and its lines when references change at the same HEAD', async () => {
    const { drawn, show, of, change, record } = setup();
    const a = file('a.txt');
    await show(a);
    const group = { commit: M, origLine: 1, finalLine: 1, count: 1 };
    of('file')[0]?.progress?.([group], 2);
    change({ refs: true });
    await flush();
    expect(of('file')).toHaveLength(1);
    expect(of('file')[0]?.signal?.aborted).toBe(false);
    expect(record(a)?.arrived).toEqual([group]);
    expect(drawn).toEqual([]);
    of('file')[0]?.answer({ ...keyed, pendingStore: true });
    await flush();
    change({ refs: true });
    await flush();
    expect(of('marks')[0]?.signal?.aborted).toBe(false);
    expect(of('file')).toHaveLength(1);
  });

  it('counts a HEAD that only an unfinished refresh read as a move', async () => {
    const { store, show, of, state } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer(answerOf(M, 2, 'cache'));
    await vi.advanceTimersByTimeAsync(1000);
    of('recheck')[0]?.rechecked(false);
    await flush();
    state.head = X;
    void store.refresh(a);
    await flush();
    expect(of('file')[1]?.head).toBe(X);
    state.head = M;
    void store.refresh(a);
    await flush();
    of('file')[2]?.answer(answerOf(M, 2, 'cache'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('recheck')).toHaveLength(2);
  });

  it('waits for the typing pause after Enter at the end of a file without a final line break', async () => {
    const { show, of, record } = setup();
    const a = file('a.txt', 'one\ntwo');
    await show(a);
    of('file')[0]?.answer(answerOf(M, 2));
    await flush();
    await a.type('\n', [1, 3]);
    await vi.advanceTimersByTimeAsync(999);
    expect(of('contents')).toHaveLength(0);
    expect(record(a)?.answer?.blame.lineCount).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(of('contents')).toHaveLength(1);
  });

  /** Edits `a` and hides it, so its unsaved text blame starts as hidden work. */
  const hiddenEdit = async () => {
    const lens = setup();
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((n) => file(n));
    await lens.show(a!);
    lens.of('file')[0]?.answer(answerOf(M, 2));
    await flush();
    await a!.type('x\n', [0, 0]);
    await lens.show(b!);
    await vi.advanceTimersByTimeAsync(1000);
    expect(lens.of('contents')).toHaveLength(1);
    return { ...lens, a: a!, b: b!, c: c!, d: d! };
  };

  it('gives an unsaved text blame the priority of its editor now', async () => {
    const { show, of, a, b, c, d } = await hiddenEdit();
    await show(a, b, c);
    await show(a, b, c, d);
    expect(of('contents')[0]?.signal?.aborted).toBe(false);
  });

  it('blames unsaved text again when its hidden blame was cancelled as piled up', async () => {
    const { show, of, a, b, c, d } = await hiddenEdit();
    await show(b, c, d);
    expect(of('contents')[0]?.signal?.aborted).toBe(true);
    of('file')
      .slice(1)
      .forEach((run) => run.answer(answerOf(M, 2)));
    await flush();
    await show(a);
    of('file').at(-1)?.answer(answerOf(M, 2));
    await flush();
    expect(of('contents')).toHaveLength(2);
  });

  it('never cuts off the blame of a document that is shown, however slow files are shown in turn', async () => {
    const { show, of, record } = setup();
    const documents = ['a', 'b', 'c', 'd', 'e'].map((name) => file(name));
    const [a, b, c] = documents;
    const isBlamed = (document: FakeDocument) => {
      const { path } = document.uri;
      const run = of('file').findLast((one) => path.endsWith(`/${one.path}`));
      return record(document) !== undefined && run?.signal?.aborted === false;
    };
    // The one that was hidden the longest is shown again.
    for (const document of [a!, b!, c!, a!, b!]) {
      await show(document);
    }
    expect(isBlamed(b!)).toBe(true);
    // Any order, also with two editors side by side.
    let random = 1;
    const pick = () => {
      random = (random * 48_271) % 2_147_483_647;
      return documents[random % documents.length]!;
    };
    for (let turn = 0; turn < 400; turn++) {
      const shown = [...new Set(turn % 2 === 0 ? [pick()] : [pick(), pick()])];
      await show(...shown);
      expect(shown.map(isBlamed), `turn ${turn}`).toEqual(
        shown.map(() => true),
      );
    }
  });
});
