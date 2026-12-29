// filid:contract AC-pr-review-sent-threads
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PullThread } from '@plumbline/core/tools/github';
import { withArrived } from '../lib/send/withArrived';
import { withPage } from '../lib/state/pages/withPage';
import type { ReviewDependencies } from '../types/reviewDependencies';
import {
  FACTS,
  memoryFiles,
  openedOf,
  reviewSetup,
} from './helpers/reviewSetup';
import {
  COMMENT,
  LOST,
  openWindow,
  OWNER,
  TICK,
  WAITING,
  world,
} from './helpers/sendingSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const PAGE = 2;
const OTHERS = 5;
type Told = PullThread & { readonly id: number };
const withoutId = (thread: Told): PullThread => ({
  ...thread,
  ...{ id: undefined },
});
const other = (id: number): Told => ({
  ...{ id, path: 'docs/b.md', line: id, side: 'head', isResolved: false },
  ...{ isOutdated: false, commentCount: 1, review: `PRR_other_${id}` },
  comments: [{ author: 'bob', body: 'Hm', createdAt: 60 }],
});
/** The comment of the user as GitHub tells it, which writes the ends of lines in its own way. */
const own = (id: number, review: string, body = WAITING.body): Told => ({
  ...{ ...other(id), path: WAITING.path, line: WAITING.line, review },
  comments: [
    { author: 'me', body: body.replaceAll('\n', '\r\n'), createdAt: 1001 },
  ],
});
const nextTasks = async () => {
  for (let turn = 0; turn < 5; turn++) {
    await new Promise(setImmediate);
  }
};

/** When things happen, counted in the answers that come before. */
interface Course {
  /** The user sends the review, after the pull request can be seen. */
  readonly takenAfter: number;
  /** The answer to that is there, after the user sent it. */
  readonly learnedAfter: number;
  /** Whether GitHub looks at what it has when it is asked, just before the answer, or tells nothing of the review yet. */
  readonly looks: 'first' | 'last' | 'late';
  /** Where GitHub tells the new conversation. */
  readonly place: 'end' | 'front';
  /** Whether reading what waits on this machine takes time too, and whether what was asked for last comes first. */
  readonly disk: 'quick' | 'slow' | 'overtaken';
}

/**
 * Runs a reading and a sending beside each other, and gives what was shown of the comment after GitHub had answered; nothing
 * when all was read before the user sent.
 */
const run = async (how: 'first' | 'again', course: Course) => {
  const github = world();
  const threads = Array.from({ length: OTHERS }, (_, at) => other(at + 1));
  const { promise, resolve: learn } = Promise.withResolvers<void>();
  github.now.answer = promise;
  /** The answers that are on their way. */
  const coming: (() => void)[] = [];
  let isHeld = false;
  const later = async <T>(look: () => T): Promise<T> => {
    const seen = look();
    if (isHeld) {
      await new Promise<void>((done) => coming.push(done));
    }
    return course.looks === 'first' ? seen : look();
  };
  let taken = 0;
  /** What GitHub has, with the review once that was sent. */
  const now = () => {
    if (github.sent.length > taken) {
      taken = github.sent.length;
      const added = own(OTHERS + 1, `PRR_${taken}`);
      const at = course.place === 'end' ? threads.length : 0;
      threads.splice(at, 0, ...(course.looks === 'late' ? [] : [added]));
    }
    return threads;
  };
  const pageAfter = (id: number) => {
    const all = now();
    const from = all.findIndex((one) => one.id === id) + 1;
    const page = all.slice(from, from + PAGE);
    return {
      threads: page.map(withoutId),
      ...(from + PAGE < all.length && {
        next: { threads: String(page.at(-1)?.id) },
      }),
    };
  };
  const files = memoryFiles();
  await files.append(OWNER, [COMMENT, TICK]);
  const answers: Partial<ReviewDependencies> = {
    openedPull: (_repository, number) =>
      later(() => {
        const mark = github.sent.length > 0 ? 'viewed' : 'unviewed';
        const viewed = new Map([['docs/b.md', mark] as const]);
        const facts = { ...FACTS, number };
        const value = openedOf(number, { facts, viewed, ...pageAfter(0) });
        return { ok: true, value };
      }),
    morePull: (_repository, _number, { threads: id }) =>
      later(() => ({
        ...{ ok: true },
        value: { viewed: new Map(), ...pageAfter(Number(id)) },
      })),
  };
  const read: typeof files.read = async (owner) => {
    const kept = await files.read(owner);
    return course.disk !== 'quick' ? later(() => kept) : kept;
  };
  const made = reviewSetup({
    ...{ ...github.answers, ...answers },
    unsent: { ...files, read },
  });
  if (how === 'again') {
    await made.read();
  }
  isHeld = true;
  let isRead = false;
  const reading = (
    how === 'again' ? made.reviewer.refresh() : made.read()
  ).then(() => (isRead = true));
  let sending: Promise<unknown> = Promise.resolve();
  let hasLearned = false;
  const shown: string[] = [];
  const note = () => {
    const { files: rows = [] } = made.told('files') ?? {};
    const [mine, theirs] = rows;
    hasLearned ||= made.told('sent') !== undefined;
    if (hasLearned && mine !== undefined) {
      shown.push(`${mine.threads} ${theirs?.viewed}`);
    }
  };
  let isSeen = false;
  let [untilTaken, untilLearned] = [course.takenAfter, course.learnedAfter];
  let isTaken = false;
  let isSent = false;
  while (!isRead || !isSent) {
    await nextTasks();
    note();
    const { draft } = made.reviewer.shown();
    isSeen ||= draft?.kind === 'draft' && made.told('pull') !== undefined;
    if (isSeen && !isTaken && isRead && coming.length === 0) {
      return undefined;
    }
    if (isSeen && !isTaken && untilTaken-- === 0) {
      const turn = draft?.kind === 'draft' ? draft.turn : 0;
      sending = made.press({ kind: 'send', turn }).then(() => (isSent = true));
      isTaken = true;
      await nextTasks();
    }
    if (isTaken && untilLearned-- === 0) {
      learn();
      await nextTasks();
      note();
    }
    (course.disk === 'overtaken' ? coming.pop() : coming.shift())?.();
  }
  await Promise.all([reading, sending]);
  await nextTasks();
  note();
  const { files: rows = [] } = made.told('files') ?? {};
  const most = made.page.posted.flatMap((one) =>
    one.kind === 'files' ? [one.files[0]?.threads ?? 0] : [],
  );
  return {
    ...{ shown: [...new Set(shown)], sent: github.sent.length },
    ...{ most: Math.max(...most), others: rows[1]?.threads },
  };
};

describe('a comment that was sent while the conversations were read', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each<['first' | 'again', Course['disk']]>([
    ['first', 'quick'],
    ['again', 'quick'],
    ['first', 'slow'],
    ['again', 'slow'],
    ['first', 'overtaken'],
    ['again', 'overtaken'],
  ])(
    'is shown once whatever came before what: read %s, with a disk that is %s',
    async (how, disk) => {
      const wrong: string[] = [];
      let count = 0;
      for (const looks of ['first', 'last', 'late'] as const) {
        for (const place of ['end', 'front'] as const) {
          let isOver = false;
          for (let takenAfter = 0; !isOver; takenAfter++) {
            for (let learnedAfter = 0; learnedAfter < 6; learnedAfter++) {
              const when = { learnedAfter, takenAfter };
              const got = await run(how, { disk, looks, place, ...when });
              isOver ||= got === undefined;
              if (got === undefined) {
                break;
              }
              const { most, others, sent, shown } = got;
              const said = `${sent}: ${shown.join(', ')} | ${most} ${others}`;
              count += 1;
              if (said !== `1: 1 viewed | 1 ${OTHERS}`) {
                wrong.push(
                  `${looks} ${place} ${JSON.stringify(when)}: ${said}`,
                );
              }
            }
          }
        }
      }
      expect(wrong.slice(0, 5)).toEqual([]);
      expect(count).toBeGreaterThan(50);
    },
    180_000,
  );

  it('is one of several, each of which is shown once, also in other words', () => {
    const told = withoutId(own(1, 'PRR_1', 'One'));
    const opened = openedOf(2, { threads: [told, { ...told, line: 9 }] });
    const comments = ['One', 'Two', 'One', 'Three'].map((body) => ({
      ...{ ...WAITING, body },
    }));
    const bodies = ({ threads }: typeof opened) =>
      threads.map((one) => one.comments[0]?.body);
    const review = { id: 'PRR_1', comments };
    const joined = withArrived(opened, { review }, 1000);
    expect(bodies(joined)).toEqual(['One', 'One', 'Two', 'Three']);
    const more = { viewed: new Map(), threads: [{ ...told, comments: [] }] };
    const page = withPage(joined, undefined, more).opened!;
    expect(bodies(page)).toEqual(['One', 'One', undefined, 'Two']);
    const last = [told, { ...told, comments: [] }];
    const whole = withPage(page, undefined, { ...more, threads: last });
    expect(whole.opened?.threads).toHaveLength(5);
    // Another review with the same words is another conversation.
    const other = { id: 'PRR_2', comments: comments.slice(0, 1) };
    expect(withArrived(opened, { review: other }, 1000).threads).toHaveLength(
      3,
    );
  });

  it.each([
    [
      ['A', 'A', 'B', 'B'],
      ['A', 'B'],
      ['A', 'B', 'A', 'B'],
    ],
    // GitHub ends the lines in its own way.
    [['A\nB', 'C\nD'], ['A\r\nB'], ['A\r\nB', 'C\nD']],
  ])(
    'gives its place to one that GitHub tells, and to no other: %j after %j',
    (bodies, there, expected) => {
      const review = {
        id: 'PRR_1',
        comments: bodies.map((body) => ({ ...WAITING, body })),
      };
      const joined = withArrived(openedOf(2), { review }, 1000);
      const threads = there.map((body, at) => ({
        ...withoutId(own(at, 'PRR_1')),
        comments: [{ author: 'me', body, createdAt: 1001 }],
      }));
      // They come with one page or with two.
      const page = { viewed: new Map(), threads };
      const once = withPage(joined, undefined, page).opened!;
      const twice = threads.reduce(
        (opened, one) =>
          withPage(opened, undefined, { ...page, threads: [one] }).opened!,
        joined,
      );
      for (const { threads: shown } of [once, twice]) {
        expect(shown.map((one) => one.comments[0]?.body)).toEqual(expected);
      }
    },
  );

  it.each([
    [59, 1],
    [60, 0],
    // A clock that is set back must not keep it for long.
    [-59, 1],
    [-60, 0],
  ])(
    'stays for a minute when GitHub does not tell of it: %i s later %i',
    async (seconds, count) => {
      const github = world();
      const made = await openWindow(github, [COMMENT]);
      await made.send();
      const mine = () => made.told('files')?.files[0]?.threads;
      expect(mine()).toBe(1);
      github.now.seconds += seconds;
      await made.reviewer.refresh();
      expect(mine()).toBe(count);
      await made.reviewer.refresh();
      expect(mine()).toBe(count);
    },
  );

  it('is the only one that stays, and once also in an answer without further pages', async () => {
    const github = world();
    // Somebody else wrote it in the same moment, and deleted it again.
    const { seconds } = github.now;
    const comments = [{ author: 'bob', body: 'Oh', createdAt: seconds }];
    let threads = [{ ...withoutId(own(1, 'PRR_other')), comments }];
    const made = await openWindow(github, [COMMENT], memoryFiles(), {
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { threads }),
      }),
    });
    await made.send();
    const mine = () => made.told('files')?.files[0]?.threads;
    expect(mine()).toBe(2);
    threads = [];
    await made.reviewer.refresh();
    expect(mine()).toBe(1);
    threads = [withoutId(own(2, 'PRR_1'))] as typeof threads;
    await made.reviewer.refresh();
    expect(mine()).toBe(1);
  });

  it('is shown once when its answer was lost and it is found again', async () => {
    const github = world();
    github.now.failure = LOST;
    const threads: PullThread[] = [];
    const made = await openWindow(github, [COMMENT], memoryFiles(), {
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { threads: [...threads] }),
      }),
    });
    await made.send();
    github.tookReview();
    threads.push(withoutId(own(1, 'PRR_9')));
    await made.reviewer.refresh();
    const mine = () => made.told('files')?.files[0]?.threads;
    expect(mine()).toBe(1);
    github.now.failure = undefined;
    github.now.seconds += 60;
    await made.send();
    expect(made.told('unsent')?.comments).toEqual({});
    expect(github.sent).toHaveLength(1);
    expect(mine()).toBe(1);
  });
});
