// filid:contract AC-graph-view-operating
import { describe, expect, it, vi } from 'vitest';
import { DONE_CASES } from './helpers/ends';
import { FACT_CASES, idAt } from './helpers/facts';
import { operatingFixture } from './helpers/operating';

type Made = ReturnType<typeof operatingFixture>;

const SAFE = {
  head: { kind: 'branch', name: 'main', commit: idAt(1) },
} as const;
const changes = (changed: number, untracked = 0) => ({
  changes: { changed, untracked, conflicted: 0 },
});
describe('an operation', () => {
  it('is read, and run at once when it needs no question', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('switch-branch');
    const input = { ref: 'refs/heads/side' };
    expect(last()).toMatchObject({ kind: 'preview', input });
    answer('switch-branch', SAFE);
    expect(asked).toEqual([]);
    expect(last()).toMatchObject({ kind: 'run', preview: 10, choice: {} });
  });

  it('removes a name without a question, also when no row has its commit', () => {
    const { answer, asked, last, readAgain, start } = operatingFixture();
    readAgain(9, 8);
    start('forget-remote-branch');
    const { asked: input } = FACT_CASES['forget-remote-branch'];
    expect(last()).toMatchObject({ kind: 'preview', input });
    answer('forget-remote-branch');
    expect(asked).toEqual([]);
    expect(last()).toMatchObject({ kind: 'run', preview: 10 });
  });

  it('is run after a text was changed only when all facts are the same', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('push-stash');
    answer('push-stash', changes(1));
    asked[0]?.agree([], 'Later');
    const input = { message: 'Later' };
    expect(last()).toMatchObject({ kind: 'preview', input });
    answer('push-stash', changes(1));
    expect([asked.length, last()?.kind]).toEqual([1, 'run']);
  });

  it('is asked about again when a fact is another one, with what was chosen in sight', () => {
    const { answer, asked, last, start } = operatingFixture();
    const label = 'Also 2 files git does not track';
    start('push-stash');
    answer('push-stash', changes(1, 2));
    asked[0]?.agree([label], 'Later');
    answer('push-stash', changes(2, 2));
    expect(asked[1]?.question.options).toMatchObject([{ label, isOn: true }]);
    asked[1]?.agree([], 'Later');
    expect(last()).toMatchObject({ kind: 'run', choice: {} });
  });

  it('takes a file that was changed again for another fact', () => {
    const { answer, asked, last, operations, start } = operatingFixture();
    start('push-stash');
    const at = (mark: string) => ({ ...changes(1), mark });
    answer('push-stash', at('1'));
    asked[0]?.agree([], 'Later');
    answer('push-stash', at('2'));
    expect([asked.length, last()?.kind]).toEqual([2, 'preview']);
    operations.reset();
  });

  it('forgets what was agreed to when another way is chosen', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('reset');
    answer('reset', changes(1));
    asked[0]?.way(2);
    expect(last()).toMatchObject({ kind: 'preview', input: { mode: 'hard' } });
    answer('reset', changes(1));
    expect([asked.length, last()?.kind]).toEqual([2, 'preview']);
    asked[1]?.way(0);
    asked[1]?.cancel();
    answer('reset', changes(1));
    expect(asked).toHaveLength(2);
  });

  it('asks for a name first, and again in the same place when git refuses it', () => {
    const { asked, hints, last, operations, start } = operatingFixture();
    start('create-branch');
    asked[0]?.agree(['Switch to it'], 'a b');
    const sent = { row: 1, commit: idAt(2), name: 'a b' };
    expect(last()).toMatchObject({ kind: 'preview', input: sent });
    operations.takePreview({
      ...{ operation: 'create-branch', request: 1 },
      input: { commit: idAt(2), name: 'a b' },
      refusal: { kind: 'refused', reason: 'name-taken' },
    });
    expect([hints, asked[1]?.problem]).toEqual([[], 'This name is taken']);
    expect(asked[1]?.question.field?.value).toBe('a b');
    expect(asked[1]?.question.options).toMatchObject([{ isOn: true }]);
  });

  it('shows what was chosen beside the name in the question that follows', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('create-branch');
    asked[0]?.agree(['Switch to it'], 'n');
    // Text that is not saved has it asked about after all.
    answer('create-branch', SAFE, { unsaved: ['a'] });
    expect(asked[1]?.question.options).toMatchObject([
      { label: 'Switch to it', isOn: true },
    ]);
    asked[1]?.agree(['Switch to it']);
    const choice = { switchesToIt: true };
    expect(last()).toMatchObject({ kind: 'run', choice });
  });
});

describe('the commit of an operation', () => {
  it('is found in the graph of the moment, and goes with its id', () => {
    const { asked, last, readAgain, start } = operatingFixture();
    start('create-branch');
    readAgain(9, 8, 1, 2, 3);
    asked[0]?.agree([], 'n');
    const input = { row: 3, commit: idAt(2), name: 'n' };
    expect(last()).toMatchObject({ kind: 'preview', graph: 2, input });
  });

  it('is not asked about any more when it is gone', () => {
    const { hints, readAgain, said, start } = operatingFixture();
    readAgain(9, 8);
    start('cherry-pick');
    const gone = 'The commit is not in the graph any more';
    expect([said, hints]).toEqual([[], [gone]]);
  });

  it('is each one of a new order', () => {
    const { last, readAgain, said, start } = operatingFixture();
    start('rewrite');
    const commits = [
      { row: 2, commit: idAt(3) },
      { row: 1, commit: idAt(2) },
    ];
    expect(last()).toMatchObject({ input: { groups: [{ commits }] } });
    readAgain(1, 2);
    start('rewrite');
    expect(said).toHaveLength(1);
  });
});

describe('several operations', () => {
  it('are told apart by the preview they were started with', () => {
    const { answer, end, outcomes, start } = operatingFixture();
    start('switch-branch');
    answer('switch-branch', SAFE);
    start('switch-branch');
    answer('switch-branch', SAFE);
    end('switch-branch', { kind: 'done', done: {} }, 10, { branch: 'first' });
    expect(outcomes[0]?.text).toMatch(/^Switched to .first.$/);
  });

  it('have one question at a time, and only the last one is read', () => {
    const { answer, asked, end, last, outcomes, start } = operatingFixture();
    start('switch-branch');
    answer('switch-branch', SAFE);
    start('delete-branch');
    // The first one cannot go on over what the user does now.
    end('switch-branch', { kind: 'done', done: {} }, 10);
    expect(outcomes).toHaveLength(1);
    expect(last()?.operation).toBe('delete-branch');
    answer('switch-branch', SAFE, { request: 1 });
    expect(asked).toEqual([]);
    answer('delete-branch', {}, { request: 3 });
    expect(asked).toHaveLength(1);
    // What its line has told is chosen by agreeing, with no box to tick.
    asked[0]?.agree();
    expect(last()).toMatchObject({ kind: 'run', choice: { force: true } });
  });

  it('goes on while the name for another one is asked for', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('fetch');
    start('create-branch');
    expect(asked).toHaveLength(1);
    answer('fetch', {}, { request: 1 });
    expect(last()).toMatchObject({ kind: 'run', preview: 10 });
  });

  it('goes on when a question that came after it is cancelled', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('fetch');
    start('create-branch');
    asked[0]?.cancel();
    answer('fetch', {}, { request: 1 });
    expect(last()).toMatchObject({ kind: 'run', operation: 'fetch' });
  });

  it('goes on when a question that was there before it is cancelled', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('rewrite');
    answer('rewrite');
    start('fetch');
    asked[0]?.cancel();
    answer('fetch', {}, { request: 2 });
    expect(last()).toMatchObject({ kind: 'run', operation: 'fetch' });
  });

  it('tells who began it when another question takes the place of its own', () => {
    const { answer, asked, operations, start } = operatingFixture();
    const left = vi.fn();
    const begin = () =>
      operations.start('rewrite', FACT_CASES.rewrite.asked, { onLeft: left });
    begin();
    answer('rewrite');
    start('drop-stash');
    expect(left).not.toHaveBeenCalled();
    answer('drop-stash');
    // The page takes the former question away without its cancel.
    expect(left).toHaveBeenCalledOnce();
    asked[1]?.cancel();
    expect(left).toHaveBeenCalledOnce();
    begin();
    answer('rewrite');
    start('create-branch');
    expect(left).toHaveBeenCalledTimes(2);
  });

  it('tells nobody of a question that was agreed to, or forgotten with its repository', () => {
    const { answer, asked, operations, start } = operatingFixture();
    const left = vi.fn();
    const begin = () => {
      operations.start('rewrite', FACT_CASES.rewrite.asked, { onLeft: left });
      answer('rewrite');
    };
    begin();
    asked[0]?.agree();
    start('create-branch');
    operations.start('create-branch', FACT_CASES['create-branch'].asked, {
      onLeft: left,
    });
    asked[2]?.agree([], 'n');
    answer('create-branch', SAFE);
    start('create-branch');
    begin();
    operations.reset();
    start('create-branch');
    expect(left).not.toHaveBeenCalled();
  });

  it('tells nobody while the questions of one press follow each other', () => {
    const { answer, asked, operations } = operatingFixture();
    const left = vi.fn();
    operations.start('create-branch', FACT_CASES['create-branch'].asked, {
      onLeft: left,
    });
    asked[0]?.agree(['Switch to it'], 'n');
    answer('create-branch', SAFE, { unsaved: ['a'] });
    expect([asked.length, left.mock.calls.length]).toEqual([2, 0]);
  });

  it('tells who began it once also after another way was chosen', () => {
    const { answer, asked, operations } = operatingFixture();
    const left = vi.fn();
    operations.start('reset', FACT_CASES.reset.asked, { onLeft: left });
    answer('reset');
    asked[0]?.way(0);
    answer('reset');
    expect(left).not.toHaveBeenCalled();
    asked[1]?.cancel();
    expect(left).toHaveBeenCalledOnce();
  });

  it.each<[string, (made: Made) => void]>([
    [
      'the question is cancelled',
      ({ answer, asked }) => {
        answer('rewrite');
        asked[0]?.cancel();
      },
    ],
    [
      'it is refused',
      ({ operations }) =>
        operations.takePreview({
          ...{ operation: 'rewrite', input: FACT_CASES.rewrite.input },
          ...{ request: 1, refusal: { kind: 'refused', reason: 'busy' } },
        }),
    ],
    [
      'it cannot be read',
      ({ operations }) =>
        operations.takePreview({
          ...{ operation: 'rewrite', input: FACT_CASES.rewrite.input },
          ...{ request: 1, error: 'Why' },
        }),
    ],
    ['its message is refused', ({ operations }) => operations.drop(1, 'x')],
    ['another one takes its place', ({ start }) => start('fetch')],
    ...(
      [
        ['refused', { kind: 'refused', reason: 'changed' }],
        ['failed', { kind: 'failed', finished: [], text: '' }],
        [
          'cancelled',
          { kind: 'cancelled', finished: [], text: '', isForced: false },
        ],
      ] as const
    ).map(([how, ended]): [string, (made: Made) => void] => [
      `it is ${how} once it was agreed to`,
      ({ answer, asked, end }) => {
        answer('rewrite');
        asked[0]?.agree();
        end('rewrite', ended);
      },
    ]),
  ])('tells who began it once when %s', (_, act) => {
    const made = operatingFixture();
    const left = vi.fn();
    made.operations.start('rewrite', FACT_CASES.rewrite.asked, {
      onLeft: left,
    });
    expect(left).not.toHaveBeenCalled();
    act(made);
    expect(left).toHaveBeenCalledOnce();
    // A later question takes the place of none.
    made.start('create-branch');
    expect(left).toHaveBeenCalledOnce();
  });

  it('tells who began it when its commits are gone, and not when it was run or forgotten', () => {
    const made = operatingFixture();
    const { answer, asked, end, operations, readAgain } = made;
    const left = vi.fn();
    const begin = () =>
      operations.start('rewrite', FACT_CASES.rewrite.asked, { onLeft: left });
    begin();
    answer('rewrite');
    asked[0]?.agree();
    end('rewrite', { kind: 'done', done: DONE_CASES.rewrite.done });
    begin();
    operations.reset();
    expect(left).not.toHaveBeenCalled();
    readAgain(9);
    begin();
    expect(left).toHaveBeenCalledOnce();
  });

  it('are forgotten with their repository, and one of them when it was refused', () => {
    const { answer, operations, said, start } = operatingFixture();
    start('switch-branch');
    operations.reset();
    answer('switch-branch', SAFE, { request: 1 });
    start('switch-branch');
    operations.drop(2, 'x');
    answer('switch-branch', SAFE, { request: 2 });
    expect(said.map(({ kind }) => kind)).toEqual(['preview', 'preview']);
  });
});
