// filid:contract AC-pr-review-unsent
import { describe, expect, it, vi } from 'vitest';
import { KEPT } from '../constants/kept';
import { createUnsent } from '../lib/unsent/createUnsent';
import { nothingWaits } from '../lib/unsent/nothingWaits';
import { foldUnsent, NOTHING_UNSENT } from '../lib/unsent/foldUnsent';
import type { UnsentOperation, UnsentOwner } from '../types/unsent';
import { HEAD, memoryFiles } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const OWNER: UnsentOwner = {
  ...{ host: 'github.com', owner: 'up', repo: 'r', number: 7, login: 'me' },
};
const KEY = JSON.stringify(OWNER);
const tick = (path: string, isViewed = true): UnsentOperation => ({
  ...{ op: 'tick', path, isViewed, blob: 'c'.repeat(40) },
});
const comment = (id: string): UnsentOperation => ({
  ...{ op: 'comment', id, commit: HEAD, path: 'a', line: 3, body: `It\n${id}` },
});

describe('what waits to be sent', () => {
  it('is what the later operation about each thing says', () => {
    const folded = foldUnsent(NOTHING_UNSENT, [
      ...[tick('a'), tick('b'), tick('a', false)],
      ...[comment('1'), comment('2'), { op: 'untick', path: 'b' } as const],
      { op: 'drop', id: '1' },
    ]);
    expect([...folded.ticks.keys()]).toEqual(['a']);
    expect(folded.ticks.get('a')?.isViewed).toBe(false);
    expect(folded.comments).toEqual([
      { id: '2', commit: HEAD, path: 'a', line: 3, body: 'It\n2' },
    ]);
  });

  it('outlives the window that made it, and has what another window adds', async () => {
    const files = memoryFiles();
    const [one, other] = [createUnsent(files), createUnsent(files)];
    await Promise.all([
      one.add(OWNER, [tick('a')]),
      other.add(OWNER, [comment('1')]),
    ]);
    expect(one.of(OWNER).comments).toEqual([]);
    const seen = await one.read(OWNER);
    expect([seen.ticks.size, seen.comments.length]).toEqual([1, 1]);
    const later = createUnsent(files);
    expect(later.of(OWNER)).toBe(NOTHING_UNSENT);
    expect(await later.read(OWNER)).toEqual(seen);
    const elsewhere = { ...OWNER, login: 'you' };
    expect(await later.read(elsewhere)).toEqual(NOTHING_UNSENT);
  });

  it('has the ids of the reviews that arrived, also when it is read again', async () => {
    const files = memoryFiles();
    await createUnsent(files).add(OWNER, [{ op: 'review', id: 'PRR_1' }]);
    const { reviews } = await createUnsent(files).read(OWNER);
    expect([...reviews]).toEqual(['PRR_1']);
    expect(nothingWaits(files.kept.get(KEY) ?? [])).toBe(true);
  });

  it('has the form until a review with the same words arrives', () => {
    const attempt: UnsentOperation = {
      ...{ op: 'attempt', id: 'x', at: 5, commit: HEAD, verdict: 'approve' },
      ...{ body: 'Good\nwork', comments: [] },
    };
    const draftOf = (body: string) =>
      foldUnsent(NOTHING_UNSENT, [
        { op: 'draft', verdict: 'approve', body },
        ...[attempt, { op: 'arrived', id: 'x' } as const],
      ]).draft;
    expect(draftOf(' Good\r\nwork\n')).toBeUndefined();
    expect(draftOf('Good work')?.body).toBe('Good work');
    const emptied = foldUnsent(NOTHING_UNSENT, [
      { op: 'draft', verdict: 'approve', body: '' },
      { op: 'draft', verdict: 'comment', body: ' ' },
    ]);
    expect(emptied.draft).toBeUndefined();
  });

  it.each<[string, unknown[], boolean]>([
    ['nothing waits', [tick('a'), { op: 'untick', path: 'a' }], true],
    ['a form waits', [{ op: 'draft', verdict: 'approve', body: '' }], false],
    ['one line is no operation', [{ op: 'later' }], false],
  ])('may be removed when it is read: %s', async (_, kept, isRemoved) => {
    const files = { ...memoryFiles(), removeOld: vi.fn(async () => undefined) };
    files.kept.set(KEY, kept);
    await createUnsent(files).read(OWNER);
    expect(files.removeOld).toHaveBeenCalledTimes(isRemoved ? 1 : 0);
  });

  const attempt: UnsentOperation = {
    ...{ op: 'attempt', id: 'x', at: 5, commit: HEAD, verdict: 'approve' },
    ...{ body: 'Good', comments: [] },
  };
  const arrived: UnsentOperation = { op: 'arrived', id: 'x' };

  it.each<[string, unknown[], boolean]>([
    [
      'a review that arrived',
      [
        comment('1'),
        {
          ...attempt,
          comments: [{ id: '1', commit: HEAD, path: 'a', line: 3, body: 'It' }],
        },
        arrived,
      ],
      true,
    ],
    ['what was deleted', [comment('1'), { op: 'drop', id: '1' }], true],
    ['a comment', [attempt, arrived, comment('1')], false],
    ['a form', [{ op: 'draft', verdict: 'comment', body: 'It' }], false],
    ['a tick', [tick('a')], false],
    ['a review that may have arrived', [attempt], false],
    [
      'a review without an answer',
      [attempt, { op: 'lost', id: 'x', at: 6 }],
      false,
    ],
    ['a line of a later version', [attempt, arrived, { op: 'later' }], false],
  ])('lets a file go or stay for %s', (_, kept, isGone) => {
    expect(nothingWaits(kept)).toBe(isGone);
  });

  it('is not kept for a pull request of which nothing waits, and forgotten once its file is gone', async () => {
    const files = memoryFiles();
    const unsent = createUnsent(files);
    await unsent.read(OWNER);
    // The very same for all of them, so that none has an entry of its own.
    expect(unsent.of(OWNER)).toBe(NOTHING_UNSENT);
    await unsent.add(OWNER, [tick('a')]);
    expect(unsent.of(OWNER).ticks.size).toBe(1);
    files.kept.clear();
    await unsent.read(OWNER);
    expect(unsent.of(OWNER)).toBe(NOTHING_UNSENT);
  });

  /** Of which each has one comment that waits. */
  const many = Array.from({ length: 3 * KEPT.settled }, (_, at) => ({
    ...OWNER,
    number: 100 + at,
  }));

  it('is kept for however many something waits, and for the last ones alone once all was sent', async () => {
    const files = memoryFiles();
    const unsent = createUnsent(files);
    for (const owner of many) {
      await unsent.add(owner, [comment('1')]);
    }
    await unsent.add(OWNER, [attempt]);
    const ids = () => many.map((one) => unsent.of(one).comments[0]?.id);
    expect(ids()).toEqual(many.map(() => '1'));
    for (const owner of many) {
      await unsent.add(owner, [
        ...[{ op: 'drop', id: '1' } as const, attempt, arrived],
      ]);
    }
    const known = many.filter((one) => unsent.of(one) !== NOTHING_UNSENT);
    expect(known).toEqual(many.slice(-KEPT.settled));
    // Nobody knows whether this one arrived.
    expect(unsent.of(OWNER).attempts).toHaveLength(1);
    // What was let go of is on the disk.
    const [first = OWNER] = many;
    expect((await unsent.read(first)).taken?.id).toBe('x');
    expect(unsent.of(first).taken?.id).toBe('x');
  });

  it('is counted for the rows of a list, which takes the place of no pull request that was opened', async () => {
    const files = memoryFiles();
    const unsent = createUnsent(files);
    const sent = [attempt, arrived];
    [OWNER, ...many].forEach((one) =>
      files.kept.set(JSON.stringify(one), sent),
    );
    const [first = OWNER] = many;
    files.kept.set(JSON.stringify(first), [...sent, tick('a')]);
    await unsent.read(OWNER);
    await Promise.all(many.map((one) => unsent.look(one)));
    expect(unsent.of(OWNER).taken?.id).toBe('x');
    const known = many.filter((one) => unsent.of(one) !== NOTHING_UNSENT);
    expect(known).toEqual([first]);
    // Another window added to one that is known, and took back what waited for the other.
    files.kept.set(KEY, [...sent, comment('2')]);
    files.kept.set(JSON.stringify(first), []);
    await Promise.all([unsent.look(OWNER), unsent.look(first)]);
    expect(unsent.of(OWNER).comments).toHaveLength(1);
    expect(unsent.of(first)).toBe(NOTHING_UNSENT);
  });

  it('is written one after the other also when some were done before others came', async () => {
    const files = memoryFiles();
    const ends: (() => void)[] = [];
    const unsent = createUnsent({
      ...files,
      append: async (...all) => {
        await new Promise<void>((done) => ends.push(done));
        await files.append(...all);
      },
    });
    const first = unsent.add(OWNER, [tick('a')]);
    const second = unsent.add(OWNER, [tick('b')]);
    await vi.waitFor(() => expect(ends).toHaveLength(1));
    ends[0]?.();
    await first;
    await vi.waitFor(() => expect(ends).toHaveLength(2));
    const third = unsent.add(OWNER, [tick('c')]);
    await new Promise(setImmediate);
    expect(ends).toHaveLength(2);
    ends[1]?.();
    await second;
    await vi.waitFor(() => expect(ends).toHaveLength(3));
    ends[2]?.();
    await third;
    expect([...unsent.of(OWNER).ticks.keys()]).toEqual(['a', 'b', 'c']);
  });

  it('passes over what is no operation', async () => {
    const files = memoryFiles();
    files.kept.set(KEY, [
      ...[tick('a'), null, [], 'text', { op: 'x' }, { ...tick('b'), path: 7 }],
      ...[{ ...comment('2'), line: 0 }, comment('1')],
    ]);
    const { comments, ticks } = await createUnsent(files).read(OWNER);
    expect([ticks.size, comments.length]).toEqual([1, 1]);
  });

  it('is written in the order of the presses, and stays as it was when that fails', async () => {
    const files = memoryFiles();
    let delay = 20;
    let isFull = false;
    const unsent = createUnsent({
      ...files,
      append: async (owner, lines) => {
        await new Promise((done) => setTimeout(done, (delay -= 10)));
        if (isFull) {
          throw new Error('ENOSPC');
        }
        await files.append(owner, lines);
      },
    });
    await Promise.all([
      unsent.add(OWNER, [tick('a')]),
      unsent.add(OWNER, [{ op: 'untick', path: 'a' }]),
    ]);
    expect((await unsent.read(OWNER)).ticks.size).toBe(0);
    isFull = true;
    await expect(unsent.add(OWNER, [tick('b')])).rejects.toThrow();
    expect(unsent.of(OWNER).ticks.size).toBe(0);
    isFull = false;
    await unsent.add(OWNER, [tick('c')]);
    expect([...unsent.of(OWNER).ticks.keys()]).toEqual(['c']);
  });
});
