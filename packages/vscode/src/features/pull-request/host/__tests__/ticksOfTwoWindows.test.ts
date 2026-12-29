// filid:contract AC-pr-review-two-windows
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import type { Writing } from '@plumbline/core/tools/github';
import type { FileViewed } from '@plumbline/core/src/tools/github/types/openedPull';
import type { ReviewDependencies } from '../types/reviewDependencies';
import type { UnsentFiles } from '../types/unsent';
import {
  changed,
  diffOf,
  FACTS,
  HEAD,
  memoryFiles,
  openedOf,
} from './helpers/reviewSetup';
import { NEW_HEAD, openWindow, world } from './helpers/sendingSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const FILE = 'docs/b.md';

/** A GitHub that keeps what is marked, also when its answer is lost. */
const gitHub = () => {
  const now = {
    ...{ head: HEAD, blob: 'c'.repeat(40) },
    viewed: new Map<string, FileViewed>([
      ['a.txt', 'viewed'],
      [FILE, 'unviewed'],
    ]),
    isLost: false,
    /** Is waited for before it answers a sending, which it has taken by then. */
    answer: undefined as Promise<void> | undefined,
    /** Is called when a mark has arrived, before the window learns it. */
    onTaken: () => {},
  };
  const sent: unknown[] = [];
  const send: Writing['send'] = async (changes, onArrived) => {
    sent.push(changes);
    changes.marks.forEach(({ isViewed, path }) =>
      now.viewed.set(path, isViewed ? 'viewed' : 'unviewed'),
    );
    await now.answer;
    if (now.isLost) {
      return { kind: 'unknown', isReview: false };
    }
    now.onTaken();
    await onArrived({ marks: changes.marks });
    return undefined;
  };
  const answers = {
    openWriting: async () => ({
      ok: true,
      value: { viewer: 'me', head: now.head, reviews: [], send },
    }),
    openedPull: async (_repository, number) => {
      const facts = { ...FACTS, number, head: now.head };
      const viewed = new Map(now.viewed);
      return { ok: true, value: openedOf(number, { facts, viewed }) };
    },
    openDiff: async (_pull, askFacts) => {
      const asked = await askFacts();
      const facts = (asked.ok && asked.value) || FACTS;
      const files = [changed('a.txt'), changed(FILE, { newId: now.blob })];
      return { ok: true, value: diffOf(files, { facts }) };
    },
  } satisfies Partial<ReviewDependencies>;
  return { answers, now, sent };
};

/** Two windows with the same pull request, on the same files. */
const twoWindows = async (
  files: UnsentFiles & {
    readonly kept: Map<string, unknown[]>;
  } = memoryFiles(),
  firstOnly: (
    answers: ReturnType<typeof gitHub>['answers'],
  ) => Partial<ReviewDependencies> = () => ({}),
) => {
  const github = gitHub();
  const open = (more: Partial<ReviewDependencies> = {}) =>
    openWindow(world(), [], files, { ...github.answers, ...more });
  const first = await open(firstOnly(github.answers));
  const second = await open();
  /** Refreshes both, sends from both, and tells what GitHub says of the file then. */
  const sendBoth = async (...windows: (typeof first)[]) => {
    const all = windows.length > 0 ? windows : [first, second];
    github.now.isLost = false;
    for (const one of all) {
      await one.reviewer.refresh();
    }
    for (const one of all) {
      // The clock stands, and nothing of a review waits.
      await one.send();
    }
    return github.now.viewed.get(FILE);
  };
  return { files, first, github, open, second, sendBoth };
};

/** Starts a sending of which the answer is held back. */
const held = async (
  { github }: Awaited<ReturnType<typeof twoWindows>>,
  send: () => Promise<void>,
) => {
  const answer = Promise.withResolvers<void>();
  github.now.answer = answer.promise;
  const sending = send();
  await vi.waitFor(() => expect(github.sent).toHaveLength(1));
  return async () => {
    answer.resolve();
    await sending;
    github.now.answer = undefined;
  };
};

describe('the last press on a file', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('counts when another window has sent the one before it', async () => {
    const { first, second, sendBoth } = await twoWindows();
    await first.tick(true, FILE);
    await second.send();
    await first.tick(false, FILE);
    expect(await sendBoth()).toBe('unviewed');
  });

  it('counts in a window that was never told of the one that was sent', async () => {
    const { first, second, sendBoth } = await twoWindows();
    await first.tick(true, FILE);
    await first.send();
    await second.tick(true, FILE);
    await second.tick(false, FILE);
    expect(await sendBoth()).toBe('unviewed');
  });

  it('counts when the file of what waited is removed since', async () => {
    const { files, first, second, sendBoth } = await twoWindows();
    await first.tick(true, FILE);
    await second.reviewer.refresh();
    await first.send();
    // As a day after nothing waits any more.
    files.kept.clear();
    await second.tick(false, FILE);
    expect(await sendBoth()).toBe('unviewed');
  });

  it('counts after the answer to the one before it is lost', async () => {
    const { first, github, sendBoth } = await twoWindows();
    await first.tick(true, FILE);
    github.now.isLost = true;
    await first.send();
    await first.tick(false, FILE);
    expect(await sendBoth()).toBe('unviewed');
  });

  it('counts while the one before it is sent and its answer is lost', async () => {
    const made = await twoWindows();
    const { first, github, sendBoth } = made;
    await first.tick(true, FILE);
    github.now.isLost = true;
    const answer = await held(made, first.send);
    await first.tick(false, FILE);
    await answer();
    expect(await sendBoth()).toBe('unviewed');
  });

  it('is not undone when another window refreshes before the answer', async () => {
    const made = await twoWindows();
    const { first, second, sendBoth } = made;
    await first.tick(true, FILE);
    const answer = await held(made, first.send);
    await second.reviewer.refresh();
    await answer();
    expect(await sendBoth()).toBe('viewed');
  });

  it('is not undone when a window is opened before the answer', async () => {
    const made = await twoWindows();
    const { first, open, sendBoth } = made;
    await first.tick(true, FILE);
    const answer = await held(made, first.send);
    const later = await open();
    await answer();
    expect(await sendBoth(first, later)).toBe('viewed');
  });

  it('stays when a window that still compares has read the one before it', async () => {
    const compared = Promise.withResolvers<void>();
    let isSlow = false;
    let isComparing = false;
    const slow = (
      answers: ReturnType<typeof gitHub>['answers'],
    ): Partial<ReviewDependencies> => ({
      openDiff: async (...asked) => {
        if (isSlow) {
          isComparing = true;
          await compared.promise;
        }
        const [pull, askFacts] = asked;
        return answers.openDiff(pull, askFacts);
      },
    });
    const { first, github, second, sendBoth } = await twoWindows(
      undefined,
      slow,
    );
    await first.tick(true, FILE);
    Object.assign(github.now, { head: NEW_HEAD, blob: NEW_HEAD });
    isSlow = true;
    const renewing = first.reviewer.refresh();
    await vi.waitFor(() => expect(isComparing).toBe(true));
    await second.reviewer.refresh();
    await second.tick(true, FILE);
    compared.resolve();
    await renewing;
    isSlow = false;
    expect(await sendBoth()).toBe('viewed');
  });

  it('counts when the disk refuses what became of the one before it', async () => {
    const files = memoryFiles();
    let isRefusing = false;
    const append: UnsentFiles['append'] = async (owner, operations) => {
      if (isRefusing) {
        throw new Error('disk full');
      }
      await files.append(owner, operations);
    };
    const made = await twoWindows({ ...files, append });
    const { first, github, sendBoth } = made;
    await first.tick(true, FILE);
    github.now.onTaken = () => (isRefusing = true);
    const answer = await held(made, first.send);
    await first.tick(false, FILE);
    await answer();
    isRefusing = false;
    github.now.onTaken = () => {};
    expect(await sendBoth()).toBe('unviewed');
  });
});
