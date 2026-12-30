// filid:contract AC-blame-view-versions
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import { answerOf } from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { createActiveFetcher } from '../lib/documents/createActiveFetcher';
import { shownEditor } from '../lib/documents/utils/shownEditor';
import { shownFileEditor } from '../lib/documents/utils/shownFileEditor';
import { file, flush, keyed, M, setup, X } from './helpers/storeSetup';
import { gitUri, revisionOf } from './helpers/versionUris';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const OLD = 'c'.repeat(40);
const version = (uri: vscode.Uri) => new FakeDocument(uri, 'one\ntwo\n');
const atCommit = (name = 'a.txt') =>
  version(revisionOf('/repo/.git', OLD, name));
const atHead = () => version(gitUri('/repo/a.txt', 'HEAD'));
const inIndex = () => version(gitUri('/repo/a.txt', ''));

describe('a document that shows a version of a file', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  it('is read once the user enters it, and never for being in sight', async () => {
    const { calls, records, show, store } = setup();
    const many = Array.from({ length: 200 }, (_, n) => atCommit(`${n}.txt`));
    await show(...many);
    store.refreshAll();
    many.forEach((document) => void store.refresh(document));
    await flush();
    expect(calls).toHaveLength(0);
    expect(records.size).toBe(0);
    void store.enter(many[7]!);
    void store.enter(many[7]!);
    await flush();
    expect(calls).toMatchObject([{ kind: 'commit', path: '7.txt', head: OLD }]);
    calls[0]?.answer(keyed);
    await flush();
    expect(store.enter(many[7]!)).toBeUndefined();
    expect(records.size).toBe(1);
  });

  it('of a commit is left alone by a move of HEAD, by the references and by the rechecks', async () => {
    const { calls, change, record, show, state, store } = setup();
    const [ours, theirs] = [atCommit(), atHead()];
    // The file has a watch, which the versions beside it hear of too.
    await show(ours, theirs, file('a.txt'));
    void store.enter(ours);
    void store.enter(theirs);
    await flush();
    // Only an answer from the cache is checked once more, and none of a commit.
    calls.forEach((call) =>
      call.answer(
        call.kind === 'commit' ? { ...keyed, source: 'cache' } : keyed,
      ),
    );
    await flush();
    expect(record(ours)?.head).toBe(OLD);
    expect(record(theirs)?.head).toBe(M);
    state.head = X;
    change({ head: true });
    change({ refs: true });
    // A repository that is gone is told as every other change too.
    const all = { head: true, refs: true, shallow: true, grafts: true };
    change({ ...all, gone: true });
    await vi.advanceTimersByTimeAsync(5000);
    const kinds = calls.slice(3).map(({ kind }) => kind);
    expect(new Set(kinds)).toEqual(new Set(['file']));
    expect(record(ours)?.answer).toBeDefined();
    expect(record(theirs)?.head).toBe(M);
  });

  it.each([
    ['of a commit', atCommit, 'commit', 'shallow'],
    ['of a commit', atCommit, 'commit', 'grafts'],
    ['of the index', inIndex, 'contents', 'shallow'],
  ] as const)(
    '%s is blamed again when a clone is deepened, also with no file open, and has the end of its table until then: %#',
    async (_name, versionOf, kind, file) => {
      const { calls, change, deps, record, show, store } = setup();
      const cut = { now: [M] };
      Object.assign(deps, { readCutCommits: async () => new Set(cut.now) });
      const document = versionOf();
      await show(document);
      void store.enter(document);
      await flush();
      calls[0]?.answer(answerOf(M, 2));
      await flush();
      const shown = () => ({
        commit: record(document)?.answer?.blame.groups[0]?.commit,
        ends: [...(record(document)?.cut ?? [])],
      });
      expect(shown()).toEqual({ commit: M, ends: [M] });
      cut.now = [];
      change({ [file]: true });
      await flush();
      expect(calls.map((call) => call.kind)).toEqual([kind, kind]);
      expect(calls[1]?.head).toBe(calls[0]?.head);
      expect(shown()).toEqual({ commit: M, ends: [M] });
      calls[1]?.answer(answerOf(X, 2));
      await flush();
      expect(shown()).toEqual({ commit: X, ends: [] });
    },
  );

  it('of a commit has the end of the clone with the lines that arrive, and that of its marks run after it', async () => {
    const { calls, deps, of, record, show, store } = setup();
    const cut = { now: [M] };
    Object.assign(deps, { readCutCommits: async () => new Set(cut.now) });
    const document = atCommit();
    await show(document);
    void store.enter(document);
    await flush();
    const group = { commit: M, origLine: 1, finalLine: 1, count: 1 };
    calls[0]?.progress?.([group], 2);
    const end = () => [...(record(document)?.cut ?? [])];
    expect(record(document)?.answer).toBeUndefined();
    expect(end()).toEqual([M]);
    // It is deepened before the marks run, which reads the history once more.
    cut.now = [];
    calls[0]?.answer({ ...answerOf(M, 2), pendingStore: true });
    await flush();
    expect(end()).toEqual([M]);
    of('marks')[0]?.answer(answerOf(X, 2));
    await flush();
    expect(record(document)?.answer?.blame.groups[0]?.commit).toBe(X);
    expect(end()).toEqual([]);
  });

  it('of the index is blamed by its text, and again when HEAD moves or the text changes', async () => {
    const { change, of, record, show, state, store } = setup();
    const document = inIndex();
    await show(document);
    void store.enter(document);
    await flush();
    expect(of('contents')).toHaveLength(1);
    of('contents')[0]?.answer(answerOf(M, 2, 'unsaved'));
    await flush();
    // The time of the file on the disk can be later than that at which the line was staged.
    expect(record(document)).toMatchObject({ head: M, answer: {} });
    expect(record(document)?.writtenAt).toBeUndefined();
    state.head = X;
    change({ head: true });
    await flush();
    expect(of('contents')).toHaveLength(2);
    of('contents')[1]?.answer(answerOf(X, 2, 'unsaved'));
    await flush();
    await document.overwrite('one\n');
    await vi.advanceTimersByTimeAsync(5000);
    expect(of('contents')).toHaveLength(3);
  });

  it('has nothing when its number of lines is another one than that of the table', async () => {
    const { of, record, show, store } = setup();
    const document = atCommit();
    await show(document);
    void store.enter(document);
    await flush();
    of('commit')[0]?.answer(answerOf(M, 7));
    await flush();
    expect(record(document)?.answer).toBeUndefined();
  });

  it('leaves nothing behind once it is closed, also while it is read', async () => {
    const { of, records, show, store } = setup();
    const document = atCommit();
    await show(document);
    void store.enter(document);
    await flush();
    await document.close();
    expect(of('commit')[0]?.signal?.aborted).toBe(true);
    of('commit')[0]?.answer(keyed);
    await flush();
    expect(records.size).toBe(0);
  });

  it('is fetched at its commit in a partial clone', async () => {
    const { deps, of, record, records, show, store } = setup();
    const document = atCommit();
    await show(document);
    void store.enter(document);
    await flush();
    of('commit')[0]?.fail({ kind: 'deferred-partial-clone' });
    await flush();
    expect(record(document)?.status).toBeDefined();
    const fetcher = createActiveFetcher(
      ...([deps, records, store.refresh, () => undefined] as const),
    );
    void fetcher.fetchActive();
    await flush();
    expect(of('commit')[1]).toMatchObject({ head: OLD });
    expect(of('file')).toHaveLength(0);
    of('commit')[1]?.answer(keyed);
    await flush();
    expect(of('commit')).toHaveLength(3);
  });

  it('is where the user is, but not the file that others tell of', async () => {
    const { records, show, store } = setup();
    const [old, present] = [atCommit(), file('a.txt')];
    await show(old, present);
    expect(shownEditor(records)?.document).toBe(present);
    void store.enter(old);
    expect(shownEditor(records)?.document).toBe(old);
    expect(shownFileEditor(records)?.document).toBe(present);
  });
});
