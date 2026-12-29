// filid:contract AC-pr-review-own-work
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import type { FileViewed } from '@plumbline/core/src/tools/github/types/openedPull';
import {
  changed,
  diffOf,
  FACTS,
  memoryFiles,
  openedOf,
  reviewSetup,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NEW_HEAD = 'd'.repeat(40);

/** What GitHub and git answer, which a test changes as others work on the pull request. */
const world = () => {
  const now = {
    ...{ facts: FACTS, files: [changed('a.txt'), changed('docs/b.md')] },
    viewed: new Map<string, FileViewed>([
      ['a.txt', 'viewed'],
      ['docs/b.md', 'unviewed'],
    ]),
  };
  const compared: string[] = [];
  const answers: Parameters<typeof reviewSetup>[0] = {
    openedPull: async (_repository, number) => ({
      ok: true,
      value: {
        ...openedOf(number, { viewed: now.viewed }),
        facts: { ...now.facts, number },
      },
    }),
    openDiff: async (_pull, askFacts) => {
      const asked = await askFacts();
      const facts = (asked.ok && asked.value) || FACTS;
      compared.push(facts.head);
      return { ok: true, value: diffOf(now.files, { facts }) };
    },
  };
  return { answers, compared, now };
};

/** Opens the first file and writes into a box at a line of it. */
const writer = (made: ReturnType<typeof reviewSetup>) => {
  return async (text: string, line = 2, from = line) => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    await made.press({ kind: 'open', of: '', path: 'a.txt' });
    const [, , uri] = run.mock.calls.findLast(
      ([command]) => command === 'vscode.diff',
    )!;
    const range = new vscode.Range(from, 0, line, 0);
    const dispose = vi.fn();
    const thread = { uri, range, dispose } as unknown as vscode.CommentThread;
    await made.reviewer.addComment({ text, thread });
    return dispose;
  };
};

describe('the ticks of the user', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('wait only while GitHub says something else, and are asked of nobody', async () => {
    const { answers } = world();
    const { asked, page, read, tick, told } = reviewSetup(answers);
    await read();
    asked.length = 0;
    const ticks = () => told('unsent')?.ticks;
    expect(ticks()).toEqual({});
    await tick(true, 'a.txt', 'docs/b.md', 'forged');
    expect(ticks()).toEqual({ 'docs/b.md': true });
    await tick(false, 'a.txt', 'docs/b.md');
    expect(ticks()).toEqual({ 'a.txt': false });
    await tick(true, 'a.txt');
    expect(ticks()).toEqual({});
    expect(asked).toEqual([]);
    // Every press is answered, for the page marks the file before that.
    page.posted.length = 0;
    await tick(true, 'a.txt');
    expect(page.posted).toEqual([{ kind: 'unsent', ticks: {}, comments: {} }]);
  });

  it('leave nothing when one on a file that GitHub has not told of is taken back', async () => {
    const { answers, now } = world();
    now.viewed = new Map();
    const { kept, read, tick, told } = reviewSetup(answers);
    await read();
    await tick(false, 'a.txt');
    expect([...kept.values()].flat()).toEqual([]);
    await tick(true, 'a.txt', 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({ 'a.txt': true, 'docs/b.md': true });
    await tick(false, 'a.txt');
    expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': true });
  });

  it('go as soon as a further page says the same, and stay when it says something else', async () => {
    const { answers, now } = world();
    now.viewed = new Map();
    const page = Promise.withResolvers<void>();
    const { read, tick, told } = reviewSetup({
      ...answers,
      openedPull: async (_repository, number) => {
        const next = { files: '100' };
        return {
          ok: true,
          value: openedOf(number, { viewed: now.viewed, next }),
        };
      },
      morePull: async () => {
        await page.promise;
        const viewed = new Map<string, FileViewed>([
          ['a.txt', 'viewed'],
          ['docs/b.md', 'unviewed'],
        ]);
        return { ok: true, value: { viewed, threads: [] } };
      },
    });
    const reading = read();
    await vi.waitFor(() => expect(told('files')?.files).toHaveLength(2));
    await tick(true, 'a.txt', 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({ 'a.txt': true, 'docs/b.md': true });
    page.resolve();
    await reading;
    await vi.waitFor(() =>
      expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': true }),
    );
    expect(told('files')?.files.map(({ viewed }) => viewed)).toEqual([
      ...['viewed', 'unviewed'],
    ]);
  });

  it('are there in another window, and counted in the list', async () => {
    const { answers } = world();
    const unsent = memoryFiles();
    const first = reviewSetup({ ...answers, unsent });
    await first.read();
    await first.tick(true, 'docs/b.md');
    expect(first.told('pull')?.pull.about.unsent).toBe(1);
    await first.press({ kind: 'back' });
    expect(first.told('list')?.list).toMatchObject({
      ...{ rows: [{ unsent: 1 }, { unsent: 0 }], preview: { unsent: 1 } },
    });
    vi.restoreAllMocks();
    const second = reviewSetup({ ...answers, unsent });
    second.page.open();
    await second.press({ kind: 'list', whose: 'all', state: 'open' });
    expect(second.told('list')?.list.rows[0]?.unsent).toBe(1);
    await second.press({ kind: 'start', number: 2 });
    expect(second.told('unsent')?.ticks).toEqual({ 'docs/b.md': true });
  });

  it('fall when their file has changed since, and say so', async () => {
    const { answers, now } = world();
    const { read, reviewer, tick, told } = reviewSetup(answers);
    const viewed = () => told('files')?.files.map((one) => one.viewed);
    await read();
    await tick(true, 'docs/b.md');
    now.facts = { ...FACTS, head: NEW_HEAD };
    now.files = [changed('a.txt'), changed('docs/b.md', { newId: NEW_HEAD })];
    await reviewer.refresh();
    await vi.waitFor(() => expect(told('unsent')?.ticks).toEqual({}));
    expect(viewed()).toEqual(['viewed', 'dismissed']);
    await tick(true, 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': true });
    expect(viewed()).toEqual(['viewed', 'unviewed']);
  });

  it('of a new commit stay while another window still compares the old one', async () => {
    const { answers, now } = world();
    const unsent = memoryFiles();
    const compared = Promise.withResolvers<void>();
    let isSlow = false;
    const old = reviewSetup({
      ...{ ...answers, unsent },
      openDiff: async (...asked) => {
        await (isSlow ? compared.promise : undefined);
        return answers!.openDiff!(...asked);
      },
    });
    await old.read();
    isSlow = true;
    now.facts = { ...FACTS, head: NEW_HEAD };
    now.files = [changed('a.txt'), changed('docs/b.md', { newId: NEW_HEAD })];
    const other = reviewSetup({ ...answers, unsent });
    await other.read();
    await other.tick(true, 'docs/b.md');
    const renewing = old.reviewer.refresh();
    const ticks = () => old.told('unsent')?.ticks;
    await vi.waitFor(() => expect(ticks()).toEqual({ 'docs/b.md': true }));
    compared.resolve();
    await renewing;
    expect(ticks()).toEqual({ 'docs/b.md': true });
    expect([...unsent.kept.values()].flat()).toHaveLength(1);
  });

  it.each([
    ['its list', false],
    ['its comments', true],
  ])(
    'of a new commit stay once a window that was not told of it reads them for %s',
    async (_, hasComment) => {
      const { answers, now } = world();
      const unsent = memoryFiles();
      const old = reviewSetup({ ...answers, unsent });
      await old.read();
      const write = writer(old);
      const former = { facts: now.facts, files: now.files };
      now.facts = { ...FACTS, head: NEW_HEAD };
      now.files = [changed('a.txt'), changed('docs/b.md', { newId: NEW_HEAD })];
      const other = reviewSetup({ ...answers, unsent });
      await other.read();
      await other.tick(true, 'docs/b.md');
      if (hasComment) {
        await write('On the old one');
        // GitHub tells of the new commit, and the comment still keeps the window at the old one.
        const { facts } = now;
        Object.assign(now, former, { facts });
        await old.reviewer.refresh();
      } else {
        await old.press({ kind: 'back' });
        await old.reviewer.refresh();
        await old.press({ kind: 'start', number: 2 });
      }
      await old.press({ kind: 'commit', id: FACTS.head });
      await new Promise((done) => setTimeout(done));
      expect(old.told('unsent')?.ticks).toEqual({ 'docs/b.md': true });
      const kept = [...unsent.kept.values()].flat();
      expect(kept).not.toContainEqual(
        expect.objectContaining({ op: 'untick', path: 'docs/b.md' }),
      );
    },
  );

  it('are taken back when the files that are shown are not those of the commit that is read', async () => {
    const { answers, compared, now } = world();
    const judged = Promise.withResolvers<void>();
    const { kept, read, reviewer, tick, told } = reviewSetup({
      ...answers,
      visibleFiles: async (_wt, { files, head }) => {
        await (head === NEW_HEAD ? judged.promise : undefined);
        return { ok: true, value: files };
      },
    });
    await read();
    await reviewer.hear({ kind: 'hide', name: 'Hide docs', isOn: true });
    now.facts = { ...FACTS, head: NEW_HEAD };
    now.files = [changed('a.txt'), changed('docs/b.md', { newId: NEW_HEAD })];
    const renewing = reviewer.refresh();
    await vi.waitFor(() => expect(compared.at(-1)).toBe(NEW_HEAD));
    await vi.waitFor(() => expect(told('pull')?.pull.isBehind).toBe(false));
    await tick(true, 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({});
    expect([...kept.values()].flat()).toEqual([]);
    judged.resolve();
    await renewing;
    await tick(true, 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': true });
  });

  it('hold the last of two quick presses on the same box', async () => {
    const { answers } = world();
    const unsent = memoryFiles();
    const { append } = unsent;
    unsent.append = async (...asked) => {
      await new Promise((done) => setTimeout(done, 5));
      await append(...asked);
    };
    const { read, tick, told } = reviewSetup({ ...answers, unsent });
    await read();
    await Promise.all([tick(true, 'docs/b.md'), tick(false, 'docs/b.md')]);
    expect(told('unsent')?.ticks).toEqual({});
  });

  it('that fall and cannot be let go on the disk are told of once', async () => {
    const { answers, now } = world();
    const unsent = memoryFiles();
    const { append } = unsent;
    const { press, read, reviewer, tick } = reviewSetup({
      ...{ ...answers, unsent },
    });
    await read();
    await tick(true, 'docs/b.md');
    now.facts = { ...FACTS, head: NEW_HEAD };
    now.files = [changed('a.txt'), changed('docs/b.md', { newId: NEW_HEAD })];
    unsent.append = () => Promise.reject(new Error('ENOSPC'));
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    await reviewer.refresh();
    await press({ kind: 'commit', id: FACTS.head });
    await press({ kind: 'commit', id: '' });
    await new Promise((done) => setTimeout(done));
    expect(say).toHaveBeenCalledTimes(1);
    unsent.append = append;
  });

  it('are said to be unknown when they cannot be read', async () => {
    const { answers } = world();
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    const { read, told } = reviewSetup({
      ...answers,
      unsent: {
        read: () => Promise.reject(new Error('EACCES')),
        append: async () => undefined,
        removeOld: async () => undefined,
        removeAllOld: async () => undefined,
      },
    });
    await read();
    expect(told('files')?.files).toHaveLength(2);
    expect(say.mock.calls.flat()).toEqual([
      expect.stringContaining('could not be read'),
    ]);
  });

  it('are let go once GitHub says the same', async () => {
    const { answers, now } = world();
    const { read, reviewer, tick, told } = reviewSetup(answers);
    await read();
    await tick(true, 'docs/b.md');
    now.viewed = new Map([['docs/b.md', 'viewed']]);
    await reviewer.refresh();
    await vi.waitFor(() => expect(told('unsent')?.ticks).toEqual({}));
    expect(told('files')?.files[1]?.viewed).toBe('viewed');
  });

  it('are told anew to the page when they could not be written', async () => {
    const { answers } = world();
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    const { page, read, tick, told } = reviewSetup({
      ...answers,
      unsent: {
        read: async () => [],
        append: () => Promise.reject(new Error('ENOSPC')),
        removeOld: async () => undefined,
        removeAllOld: async () => undefined,
      },
    });
    await read();
    page.posted.length = 0;
    await tick(true, 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({});
    expect(say.mock.calls.flat().join()).toMatch(/could not be kept/);
  });
});

describe('the comments of the user', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('wait beside their file, on the commit that was read', async () => {
    const { answers } = world();
    const made = reviewSetup(answers);
    await made.read();
    const boxes = vi.fn();
    vi.spyOn(vscode.comments, 'createCommentController').mockReturnValue({
      createCommentThread: (...[, , all]: unknown[]) => (boxes(all), {}),
      dispose: () => undefined,
    } as unknown as vscode.CommentController);
    const write = writer(made);
    const dispose = await write('\n    why()\n', 3, 2);
    expect(dispose).toHaveBeenCalled();
    expect(made.told('unsent')?.comments).toEqual({ 'a.txt': 1 });
    expect(boxes).toHaveBeenLastCalledWith([
      expect.objectContaining({ author: { name: 'me (You)' } }),
    ]);
    const [kept] = [...made.kept.values()].flat();
    expect(kept).toEqual({
      ...{ op: 'comment', id: expect.any(String), commit: FACTS.head },
      ...{ path: 'a.txt', line: 4, startLine: 3, body: '    why()' },
    });
    const { id } = kept as { id: string };
    await made.reviewer.deleteComment({ id: 'forged' });
    await made.reviewer.deleteComment(undefined);
    expect(made.told('unsent')?.comments).toEqual({ 'a.txt': 1 });
    await made.reviewer.deleteComment({ id });
    expect(made.told('unsent')?.comments).toEqual({});
  });

  it('keep the reviewer at their commit until they are gone', async () => {
    const { answers, compared, now } = world();
    const unsent = memoryFiles();
    const made = reviewSetup({ ...answers, unsent });
    await made.read();
    await writer(made)('Why?');
    now.facts = { ...FACTS, head: NEW_HEAD };
    await made.reviewer.refresh();
    const news = {
      kind: 'note',
      text: 'New commits on GitHub. Send or delete your comments to see them.',
    };
    expect(made.told('pull')?.pull.told).toEqual([news]);
    expect(compared).toEqual([FACTS.head]);
    vi.restoreAllMocks();
    // Another window begins at the same commit.
    const other = reviewSetup({ ...answers, unsent });
    await other.read();
    expect(compared).toEqual([FACTS.head, FACTS.head]);
    expect(other.told('pull')?.pull.told).toEqual([news]);
    const [kept] = [...unsent.kept.values()].flat();
    await other.reviewer.deleteComment(kept);
    await vi.waitFor(() => expect(compared.at(-1)).toBe(NEW_HEAD));
    await vi.waitFor(() => expect(other.told('pull')?.pull.told).toEqual([]));
  });

  it.each<[string, string, Parameters<typeof reviewSetup>[0]]>([
    [
      'a line that is no part of the changes',
      'This line is not among the changes',
      { changedLines: async () => ({ ok: true, value: [] }) },
    ],
    [
      'a disk that is full',
      'It could not be written',
      {
        unsent: {
          read: async () => [],
          append: () => Promise.reject(new Error('ENOSPC')),
          removeOld: async () => undefined,
          removeAllOld: async () => undefined,
        },
      },
    ],
  ])('are given back with %s', async (_, reason, replaced) => {
    const { answers } = world();
    const made = reviewSetup({ ...answers, ...replaced });
    await made.read();
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    warn.mockResolvedValue({ title: 'Copy Text' });
    const copied = vi.spyOn(vscode.env.clipboard, 'writeText');
    const dispose = await writer(made)('A long thought');
    expect(String(warn.mock.calls[0]?.[0])).toContain(reason);
    expect(copied).toHaveBeenCalledWith('A long thought');
    expect(dispose).not.toHaveBeenCalled();
    expect(made.told('unsent')?.comments).toEqual({});
  });

  it('are given back when they are longer than what is read again', async () => {
    const { answers } = world();
    const unsent = memoryFiles();
    const made = reviewSetup({ ...answers, unsent });
    await made.read();
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    const write = writer(made);
    await write('x'.repeat(65_537));
    expect(String(warn.mock.calls[0]?.[0])).toContain('65,536 characters');
    expect(made.told('unsent')?.comments).toEqual({});
    await write('x'.repeat(65_536));
    vi.restoreAllMocks();
    const other = reviewSetup({ ...answers, unsent });
    await other.read();
    expect(other.told('unsent')?.comments).toEqual({ 'a.txt': 1 });
  });

  it('are given back beside a comparison of the pull request that was read before', async () => {
    const { answers } = world();
    const made = reviewSetup(answers);
    await made.read(2);
    await made.press({ kind: 'open', of: '', path: 'a.txt' });
    const thread = {
      uri: vscode.Uri.file('/repo/a.txt'),
      range: new vscode.Range(2, 0, 2, 0),
      dispose: vi.fn(),
    } as unknown as vscode.CommentThread;
    await made.press({ kind: 'back' });
    await made.press({ kind: 'start', number: 1 });
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    await made.reviewer.addComment({ text: 'Late', thread });
    expect(String(warn.mock.calls[0]?.[0])).toContain('Open its pull request');
    expect(made.told('unsent')?.comments).toEqual({});
  });

  it('are given back while others wait for another commit in another window', async () => {
    const { answers, now } = world();
    const unsent = memoryFiles();
    const old = reviewSetup({ ...answers, unsent });
    await old.read();
    const write = writer(old);
    now.facts = { ...FACTS, head: NEW_HEAD };
    const other = reviewSetup({ ...answers, unsent });
    await other.read();
    await writer(other)('On the new one');
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    warn.mockClear();
    await write('On the old one');
    expect(String(warn.mock.calls[0]?.[0])).toContain('on other commits');
  });
});
