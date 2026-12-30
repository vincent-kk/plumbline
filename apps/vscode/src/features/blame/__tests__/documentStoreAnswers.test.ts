// filid:contract AC-blame-view-store-answers
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blameState } from '../lib/rules/blameState';
import { shownTable } from '../lib/rules/shownTable';
import { answerOf } from '#vscode/__tests__/helpers/fakeDependencies';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { M, X, file, flush, setup } from './helpers/storeSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** Lets go on what is not waiting for time, while VS Code has not told of anything more. */
const beforeNextEvent = async () => {
  for (let step = 0; step < 50; step++) {
    await Promise.resolve();
  }
};
const GROUP = { commit: M, origLine: 1, finalLine: 1, count: 1 };

describe('the answer the document store shows', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  it('keeps the end that a shallow clone had with the table that stays', async () => {
    const { change, deps, of, record, show } = setup();
    const cut = { now: [M] };
    Object.assign(deps, { readCutCommits: async () => new Set(cut.now) });
    const document = file('a.txt');
    await show(document);
    of('file')[0]?.answer(answerOf(M, 2));
    await flush();
    await document.type('x', [0, 0]);
    const ends = () => [...(record(document)?.cut ?? [])];
    expect(ends()).toEqual([M]);
    cut.now = [];
    change({ shallow: true });
    await flush();
    of('file').at(-1)?.answer(answerOf(M, 2));
    await flush();
    expect(record(document)?.answer).toBeDefined();
    expect(ends()).toEqual([M]);
    of('contents')
      .at(-1)
      ?.answer(answerOf(M, 2, 'unsaved'));
    await flush();
    expect(ends()).toEqual([]);
  });

  it('keeps the end that a shallow clone had with the lines that arrived, until the next blame begins', async () => {
    const { change, deps, of, record, show } = setup();
    const cut = { now: [M] };
    let release = () => undefined as void;
    Object.assign(deps, { readCutCommits: async () => new Set(cut.now) });
    const document = file('a.txt');
    await show(document);
    of('file')[0]?.progress?.([GROUP], 2);
    const held = new Promise<void>((resolve) => (release = resolve));
    Object.assign(deps, { readFileMark: () => held });
    cut.now = [];
    change({ shallow: true });
    await flush();
    expect(record(document)?.arrived).toEqual([GROUP]);
    expect([...(record(document)?.cut ?? [])]).toEqual([M]);
    release();
    await flush();
    expect(record(document)?.arrived).toEqual([]);
    expect(record(document)?.cut?.size).toBe(0);
  });

  it('forgets that a file was new once a commit has it', async () => {
    const { deps, of, record, store, show } = setup();
    Object.assign(deps, { isToBeCommitted: async () => true });
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.fail({ kind: 'no-key' });
    await flush();
    expect(blameState(record(a), false).kind).toBe('new');
    void store.refresh(a);
    await flush();
    of('file')[1]?.answer(answerOf(M, 2));
    await flush();
    expect(blameState(record(a), false).kind).toBe('table');
    // Nothing fits the text now, and what is awaited must not be taken for a new file.
    await a.type('x\ny\nz\n', [0, 0], [2, 0]);
    expect(blameState(record(a), true).kind).toBe('waiting');
  });

  it('moves a blame of the saved text along what was typed while it ran', async () => {
    const { show, of, record } = setup();
    const a = file('a.txt');
    await show(a);
    await a.type('x', [0, 0]);
    await a.type('new\n', [1, 0]);
    of('file')
      .at(-1)
      ?.answer({ ...answerOf(M, 2), ignoreFile: 'applied' });
    await flush();
    const { blame, ignoreFile, source } = record(a)?.answer ?? {};
    expect([source, ignoreFile, blame?.lineCount]).toEqual([
      ...['unsaved', 'applied', 3],
    ]);
    expect(blame?.groups.at(-1)).toMatchObject({ commit: M, finalLine: 3 });
    expect(blame?.groups[0]?.commit).not.toBe(M);
    expect(of('contents')).toHaveLength(1);
  });

  it('moves no blame along a write that git may have read already, when a letter is typed after that', async () => {
    const { deps, of, record, show } = setup();
    let written = 0;
    Object.assign(deps, { readFileMark: async () => `${written}` });
    const a = file('a.txt');
    await show(a);
    // Another program puts a line on top while the blame runs, and VS Code reads the text again.
    written += 1;
    await a.overwrite('new\none\ntwo\n');
    await a.type('three\n', [3, 0]);
    // git read the file after the write.
    const read = [
      { commit: X, origLine: 1, finalLine: 1, count: 1 },
      { commit: M, origLine: 1, finalLine: 2, count: 2 },
    ];
    of('file')
      .at(-1)
      ?.answer({ ...answerOf(M, 3), blame: { lineCount: 3, groups: read } });
    await flush();
    expect(record(a)?.answer).toBeUndefined();
    expect(record(a)?.unsavedText).toBe('awaited');
    expect(of('contents')).toHaveLength(1);
    of('contents')[0]?.answer(answerOf(M, 4, 'unsaved'));
    await flush();
    expect(record(a)?.answer?.blame.lineCount).toBe(4);
  });

  it('shows no blame of the saved text when it began with unsaved text, or cannot follow what was typed', async () => {
    const begun = setup();
    const a = file('a.txt');
    await a.type('x', [0, 0]);
    await begun.show(a);
    await a.type('y', [0, 0]);
    begun.of('file').at(-1)?.answer(answerOf(M, 2));
    await flush();
    expect(begun.record(a)?.answer).toBeUndefined();
    resetHost();
    const { of, record, show } = setup();
    const b = file('b.txt');
    await show(b);
    await b.type('three\nfour\n', [0, 0], [2, 0]);
    of('file').at(-1)?.answer(answerOf(M, 2));
    await flush();
    expect(record(b)?.answer).toBeUndefined();
  });

  it('shows the marked answer and ends the running blame when the marks run answers', async () => {
    const { show, of, record } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer({ ...answerOf(M, 2), pendingStore: true });
    await flush();
    const marked = answerOf(M, 2);
    of('marks')[0]?.answer(marked);
    await flush();
    expect(record(a)?.answer).toBe(marked);
    expect(record(a)?.blaming).toBeUndefined();
  });

  it('keeps the moved table when the marks run answers after an edit', async () => {
    const { show, of, record } = setup();
    const a = file('a.txt');
    await show(a);
    of('file')[0]?.answer({
      ...answerOf(M, 2),
      pendingStore: true,
      ignoreFile: 'applied',
    });
    await flush();
    await a.type('x\n', [0, 0]);
    of('marks')[0]?.answer(answerOf(M, 2));
    await flush();
    expect(record(a)?.answer?.source).toBe('unsaved');
    expect(record(a)?.answer?.blame.lineCount).toBe(3);
    expect(record(a)?.answer?.ignoreFile).toBe('applied');
  });

  /** A document that is blamed, with what answers the running blame. */
  const blamed = async () => {
    const lens = setup();
    const a = file('a.txt');
    await lens.show(a);
    const answer = async () => {
      lens.of('file').at(-1)?.answer(answerOf(M, 2));
      await flush();
    };
    await answer();
    return { ...lens, a, answer };
  };

  it('does not take a text that was written anew for the saved one, when that is told late', async () => {
    const { a, answer, of, record } = await blamed();
    const typing = a.type('three\nfour\n', [0, 0], [2, 0]);
    // The refresh begins, since VS Code still calls the document clean.
    vi.advanceTimersByTime(200);
    await typing;
    await answer();
    expect([of('file').length, record(a)?.answer]).toEqual([2, undefined]);
  });

  it('starts no blame of the file for a first letter, and one for a text from the disk', async () => {
    const { a, of } = await blamed();
    await a.type('x', [0, 0]);
    await vi.advanceTimersByTimeAsync(1000);
    expect([of('file').length, of('contents').length]).toEqual([1, 1]);
    await a.undo();
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('file')).toHaveLength(2);
    await a.overwrite('three\n');
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('file')).toHaveLength(3);
    await a.overwrite('four\n');
    await a.close();
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('file')).toHaveLength(3);
  });

  it('blames once after a checkout, which moves HEAD and writes the file', async () => {
    const { a, change, of, state } = await blamed();
    await a.overwrite('three\n');
    state.head = X;
    change({ head: true });
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('file').map((run) => run.head)).toEqual([M, X]);
  });

  it('puts nothing of the text before a change over the one after it', async () => {
    const { of, record, show } = setup();
    const a = file('a.txt');
    await show(a);
    const [running] = of('file');
    running?.progress?.([GROUP], 2);
    const table = () => shownTable(record(a)!, a.isDirty);
    expect(table()).toBeDefined();
    // VS Code says only later that the document is dirty.
    const typing = a.type('new\n', [0, 0]);
    running?.progress?.([GROUP], 2);
    expect(table()).toBeUndefined();
    running?.answer(answerOf(M, 2));
    await beforeNextEvent();
    expect([a.isDirty, table()]).toEqual([false, undefined]);
    await typing;
    expect(of('contents')).toHaveLength(1);
  });

  it('is of the text of now, however late VS Code says that the document is dirty', async () => {
    for (const isAnswered of [true, false]) {
      const { a, answer, of, record } = await blamed();
      const typing = a.type('x', [0, 0]);
      vi.advanceTimersByTime(200);
      if (isAnswered) {
        await beforeNextEvent();
        of('file').at(-1)?.answer(answerOf(M, 2));
        await beforeNextEvent();
        expect(record(a)?.answer?.source).toBe('git');
      }
      await typing;
      await answer();
      const { blame, source } = record(a)?.answer ?? {};
      expect([source, blame?.lineCount]).toEqual(
        isAnswered ? [undefined, undefined] : ['unsaved', 2],
      );
      expect(of('contents')).toHaveLength(1);
      resetHost();
    }
  });

  it('keeps the moved table beside an answer that is not used, unless HEAD moved', async () => {
    const { a, answer, change, of, record, state } = await blamed();
    await a.type('x', [0, 0]);
    change({ refs: true });
    await flush();
    await answer();
    expect(record(a)?.answer?.source).toBe('unsaved');
    // The text was blamed just now, so that the pause has nothing to ask.
    await vi.advanceTimersByTimeAsync(1000);
    expect(of('contents')).toHaveLength(1);
    state.head = X;
    change({ head: true });
    await flush();
    await answer();
    expect(record(a)?.answer).toBeUndefined();
    expect(of('contents')).toHaveLength(2);
  });

  it('blames a text at once that one change has written anew, and calls no line of it uncommitted', async () => {
    const { a, of, record } = await blamed();
    await a.type('one\r\ntwo\r\n', [0, 0], [2, 0]);
    expect(record(a)?.answer).toBeUndefined();
    expect(of('contents')).toHaveLength(1);
    of('contents')[0]?.answer(answerOf(M, 2, 'unsaved'));
    await flush();
    expect(record(a)?.answer?.blame.groups).toHaveLength(1);
    await a.type('three\nfour\n', [0, 0], [2, 0]);
    expect(record(a)?.answer).toBeUndefined();
    expect(of('contents')).toHaveLength(2);
    of('contents')[1]?.answer(answerOf(M, 2, 'unsaved'));
    await flush();
    // A file of one line has a table for each letter.
    await a.type('one', [0, 0], [2, 0]);
    await a.type('x', [0, 0]);
    expect(record(a)?.answer?.blame.lineCount).toBe(1);
  });

  it('shows no table with another number of lines than the document, also while it streams', async () => {
    const { of, record, show } = setup();
    // As of a text in which a lone carriage return ends a line for VS Code, and not for git.
    const a = file('a.txt', 'one\ntwo\nsix\n');
    await show(a);
    const [running] = of('file');
    running?.progress?.([GROUP], 2);
    const table = () => shownTable(record(a)!, a.isDirty);
    expect(table()).toBeUndefined();
    running?.answer(answerOf(M, 2));
    await flush();
    expect([table(), record(a)?.status]).toEqual([undefined, undefined]);
    await a.type('x', [0, 0]);
    expect(of('contents')).toHaveLength(1);
    of('contents')[0]?.answer(answerOf(M, 2, 'unsaved'));
    await flush();
    expect(table()).toBeUndefined();
    // A text that git counts as VS Code does, as after a save, which writes other line endings.
    await a.save();
    await flush();
    of('file').at(-1)?.progress?.([GROUP], 3);
    expect(table()).toBeDefined();
    of('file').at(-1)?.answer(answerOf(M, 3));
    await flush();
    expect(table()?.lineCount).toBe(3);
  });

  it('takes no lines from the stream of a replaced refresh', async () => {
    const { store, show, of, state, record } = setup();
    const a = file('a.txt');
    await show(a);
    state.head = X;
    void store.refresh(a);
    await flush();
    of('file')[0]?.progress?.(
      [{ commit: M, origLine: 1, finalLine: 1, count: 1 }],
      2,
    );
    expect(record(a)?.arrived).toEqual([]);
  });
});
