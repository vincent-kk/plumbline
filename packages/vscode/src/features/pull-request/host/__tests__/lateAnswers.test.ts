// filid:contract AC-pr-review-late-answers
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OpenedPull } from '@plumbline/core/tools/github';
import {
  changed,
  diffOf,
  FACTS,
  memoryFiles,
  openedOf,
  reviewSetup,
} from './helpers/reviewSetup';
import {
  NEW_HEAD,
  openWindow,
  OWNER,
  TICK,
  world,
} from './helpers/sendingSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const nextTask = () => new Promise((done) => setTimeout(done));

describe('an answer of GitHub that comes late', () => {
  afterEach(() => vi.restoreAllMocks());

  it('does not keep what failed before from being done again', async () => {
    const page = Promise.withResolvers<void>();
    let compared = 0;
    const { files, press, read, told } = reviewSetup({
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { next: { files: '100' } }),
      }),
      morePull: async () => {
        await page.promise;
        return { ok: true, value: { viewed: new Map(), threads: [] } };
      },
      openDiff: async () =>
        (compared += 1) === 1
          ? { ok: false, error: { kind: 'fetch-failed' } }
          : { ok: true, value: diffOf([changed('a.txt')]) },
    });
    const reading = read();
    await vi.waitFor(() => expect(told('files')?.told).toBeDefined());
    const again = press({ kind: 'retry' });
    page.resolve();
    await Promise.all([reading, again]);
    expect(files()).toEqual(['a.txt']);
    expect(told('files')).not.toHaveProperty('told');
  });

  it('is judged as the first one is, when the head moved while it was fetched', async () => {
    const unsent = memoryFiles();
    await unsent.append(OWNER, [TICK]);
    let asked = 0;
    const { read, told } = reviewSetup({
      unsent,
      openedPull: async (_repository, number) => {
        const head = (asked += 1) === 1 ? FACTS.head : NEW_HEAD;
        const viewed = new Map([['docs/b.md', 'unviewed' as const]]);
        const facts = { ...FACTS, number, head };
        return { ok: true, value: openedOf(number, { facts, viewed }) };
      },
      openDiff: async (_pull, askFacts) => {
        await askFacts();
        const facts = await askFacts();
        const file = changed('docs/b.md', { newId: NEW_HEAD });
        return {
          ok: true,
          value: diffOf([file], {
            facts: (facts.ok && facts.value) || FACTS,
          }),
        };
      },
    });
    await read();
    await vi.waitFor(() => expect(told('unsent')?.ticks).toEqual({}));
    expect(told('files')?.files).toMatchObject([{ viewed: 'dismissed' }]);
  });

  it('does not take back what was sent since it was asked for', async () => {
    const github = world();
    const held = Promise.withResolvers<void>();
    let isHeld = false;
    let asked = 0;
    const made = await openWindow(github, [TICK], memoryFiles(), {
      openedPull: async (_repository, number) => {
        asked += 1;
        const isMarked = github.sent.length > 0;
        const viewed: OpenedPull['viewed'] = new Map([
          ['docs/b.md', isMarked ? 'viewed' : 'unviewed'],
        ]);
        await (isHeld ? held.promise : undefined);
        const facts = { ...FACTS, number };
        return { ok: true, value: openedOf(number, { facts, viewed }) };
      },
    });
    const viewed = () => made.told('files')?.files.at(-1)?.viewed;
    isHeld = true;
    const renewing = made.reviewer.refresh();
    await made.send();
    expect(viewed()).toBe('viewed');
    held.resolve();
    await renewing;
    await nextTask();
    expect(viewed()).toBe('viewed');
    // It is asked for once more, and only when something was sent meanwhile.
    expect(asked).toBe(3);
    await made.reviewer.refresh();
    expect(asked).toBe(4);
  });

  it.each(['100', '200'])(
    'does not take back what was sent after page %s was asked for ahead',
    async (marked) => {
      const github = world();
      const held = Promise.withResolvers<void>();
      let isHeld = false;
      const asked: (string | undefined)[] = [];
      const made = await openWindow(github, [TICK], memoryFiles(), {
        openedPull: async (_repository, number) => {
          const next = { files: '100' };
          return { ok: true, value: openedOf(number, { next }) };
        },
        morePull: async (_repository, _number, { files }) => {
          asked.push(files);
          const mark = github.sent.length > 0 ? 'viewed' : 'unviewed';
          const pages = new Map([['docs/b.md', mark] as const]);
          const next = files === '100' && { next: { files: '200' } };
          await (isHeld && files === '100' ? held.promise : undefined);
          const viewed: OpenedPull['viewed'] =
            files === marked ? pages : new Map();
          return { ok: true, value: { viewed, threads: [], ...next } };
        },
      });
      const viewed = () => made.told('files')?.files.at(-1)?.viewed;
      expect(asked.splice(0)).toEqual(['100', '200']);
      isHeld = true;
      const renewing = made.reviewer.refresh();
      await vi.waitFor(() => expect(asked).toEqual(['100', '200']));
      const sending = made.send();
      await vi.waitFor(() => expect(viewed()).toBe('viewed'));
      held.resolve();
      await Promise.all([renewing, sending]);
      await nextTask();
      expect(viewed()).toBe('viewed');
      expect(asked).toEqual(['100', '200', '100', '200']);
    },
  );

  it('does not take back what was sent while a further page was read', async () => {
    const github = world();
    const held = Promise.withResolvers<void>();
    const unviewed = new Map([['docs/b.md', 'unviewed' as const]]);
    const viewedNow = new Map([['docs/b.md', 'viewed' as const]]);
    const unsent = memoryFiles();
    await unsent.append(OWNER, [TICK]);
    const { press, read, reviewer, told } = reviewSetup({
      ...{ ...github.answers, unsent },
      openedPull: async (_repository, number) => {
        const next = { files: '100' };
        const value = openedOf(number, { viewed: unviewed, next });
        return { ok: true, value };
      },
      morePull: async () => {
        const viewed = github.sent.length > 0 ? viewedNow : unviewed;
        await held.promise;
        return { ok: true, value: { viewed, threads: [] } };
      },
    });
    const reading = read();
    await vi.waitFor(() => expect(told('files')?.files).toHaveLength(2));
    const { draft } = reviewer.shown();
    const turn = draft?.kind === 'draft' ? draft.turn : 0;
    const sending = press({ kind: 'send', turn });
    await vi.waitFor(() => expect(told('unsent')?.ticks).toEqual({}));
    held.resolve();
    await Promise.all([reading, sending]);
    expect(told('files')?.files.at(-1)?.viewed).toBe('viewed');
  });
});
