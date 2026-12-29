// filid:contract AC-pr-review-code-only
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import * as vscode from 'vscode';
import type {
  CommentJudge,
  WithoutComments,
} from '@plumbline/core/features/pull-request/diff';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { comparisonTabs } from './helpers/comparisonTabs';
import { changed, diffOf, HEAD, reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

type Answer = Awaited<ReturnType<CommentJudge['withoutComments']>>;
const TEXTS: WithoutComments = {
  ...{ kind: 'stripped', base: 'f(1);', head: 'f(2);' },
  ...{ baseLines: [0], headLines: [0], isWhole: false },
};
const KEYS = {
  '<!>': 'plumbline.canCompareWithoutComments',
  '</>': 'plumbline.canCompareWithComments',
} as const;

describe('leaving comments out of every comparison', () => {
  /** What is known of each file without its comments, and which were asked for. */
  let answers: Record<string, Answer | Promise<Answer>>;
  let read: string[];
  let judge: () => ReturnType<CommentJudge['judge']>;
  let tabs: ReturnType<typeof comparisonTabs>;
  let review: ReturnType<typeof reviewSetup>;
  let front: (typeof tabs)['front'];
  let run: MockInstance<typeof vscode.commands.executeCommand>;
  let told: MockInstance<typeof vscode.window.showInformationMessage>;
  let line: MockInstance<typeof vscode.window.setStatusBarMessage>;

  beforeEach(async () => {
    [answers, read] = [{}, []];
    judge = async () => ({ kind: 'not-judged', why: 'size' });
    told = vi.spyOn(vscode.window, 'showInformationMessage');
    line = vi.spyOn(vscode.window, 'setStatusBarMessage');
    tabs = comparisonTabs();
    ({ front, run } = tabs);
    review = reviewSetup({
      openDiff: async () => ({
        ok: true,
        value: diffOf([
          ...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) =>
            changed(`${name}.ts`),
          ),
          ...(['modified', 'added', 'deleted'] as const).map((status) =>
            changed(`${status}.ts`, { status }),
          ),
        ]),
      }),
      comments: {
        judge: () => judge(),
        judgeAll: async () => [],
        withoutComments: async (_wt, { path }) => {
          read.push(path);
          return answers[path] ?? TEXTS;
        },
      },
    });
    await review.read();
  });
  afterEach(() => {
    review.reviewer.dispose();
    Object.assign(vscode.workspace, { textDocuments: [] });
    resetHost();
    vi.restoreAllMocks();
  });

  const press = async (path: string, of = '') => {
    await review.press({ kind: 'open', of, path });
    await new Promise(setImmediate);
  };
  let known: Record<string, unknown>;
  beforeEach(() => (known = {}));
  /** Whether a button of a comparison is there, by what VS Code was told last. */
  const has = (key: string) => {
    run.mock.calls
      .filter(([command]) => command === 'setContext')
      .forEach(([, name, value]) => (known[String(name)] = value));
    return known[key];
  };
  /** The buttons that stand at the top right, of which there has to be one. */
  const buttons = () =>
    Object.entries(KEYS).flatMap(([icon, key]) => (has(key) ? [icon] : []));
  /** The titles of all comparisons that were opened since the last time, without their commits. */
  const opened = () => {
    has('');
    return run.mock.calls
      .splice(0)
      .filter(([command]) => command === 'vscode.diff')
      .map(([, , , title]) => String(title).replace(/ \(.*/, ''));
  };
  /** Opens the first file and turns it on there. */
  const turnOn = async () => {
    await press('a.ts');
    await review.reviewer.compareWithoutComments();
    expect(opened()).toEqual(['a.ts', 'a.ts without comments']);
  };

  it('goes on in the next file, whose own comparison is never opened', async () => {
    await turnOn();
    await press('b.ts');
    expect(opened()).toEqual(['b.ts without comments']);
    expect(read).toEqual(['a.ts', 'b.ts']);
  });

  it('goes on in a commit of the pull request', async () => {
    await turnOn();
    await review.press({ kind: 'commit', id: HEAD });
    await press('one.txt', HEAD);
    expect(opened()).toEqual(['one.txt without comments']);
  });

  it('is turned off by the way back, also for the next file, and a tab without comments keeps its own', async () => {
    await turnOn();
    const first = front();
    await press('b.ts');
    opened();
    await review.reviewer.compareWithComments();
    expect(front().label).toMatch(/^b\.ts \(/);
    const own = front();
    tabs.show(tabs.tabs(), first);
    expect(buttons()).toEqual(['</>']);
    tabs.show(tabs.tabs(), own);
    expect(buttons()).toEqual(['<!>']);
    await press('c.ts');
    expect(opened()).toEqual(['b.ts', 'c.ts']);
  });

  it.each<[string, Answer | Promise<Answer>]>([
    ['its comments cannot be judged', { kind: 'not-judged', why: 'language' }],
    ['only its comments differ', { ...TEXTS, base: 'f(2);' }],
    ['it has no comment', { ...TEXTS, isWhole: true }],
  ])(
    'opens a file itself without a word when %s, has the button of what is left out, and stays on',
    async (_, answer) => {
      await turnOn();
      answers['b.ts'] = answer;
      await press('b.ts');
      expect(buttons()).toEqual(['</>']);
      expect([opened(), told.mock.calls, line.mock.calls]).toEqual([
        ...[['b.ts'], [], []],
      ]);
      await press('c.ts');
      expect(buttons()).toEqual(['</>']);
      expect(opened()).toEqual(['c.ts without comments']);
    },
  );

  it('is turned off where nothing is left out, and changes no tab by it', async () => {
    await turnOn();
    answers['b.ts'] = { ...TEXTS, isWhole: true };
    await press('b.ts');
    expect(buttons()).toEqual(['</>']);
    opened();
    const before = [...tabs.tabs()];
    await review.reviewer.compareWithComments();
    expect(buttons()).toEqual(['<!>']);
    expect([opened(), tabs.tabs()]).toEqual([[], before]);
    await press('c.ts');
    expect(opened()).toEqual(['c.ts']);
  });

  it('is on after a press that found nothing to leave out, and says so without a message', async () => {
    answers['a.ts'] = { ...TEXTS, base: 'f(2);' };
    await press('a.ts');
    await review.reviewer.compareWithoutComments();
    expect([told.mock.calls, line.mock.calls]).toEqual([
      [],
      [['Without its comments, a.ts is the same on both sides', 5000]],
    ]);
    expect(buttons()).toEqual(['</>']);
    opened();
    await press('b.ts');
    expect(opened()).toEqual(['b.ts without comments']);
  });

  it('goes to the tab of a file that is open without comments already, and reads nothing', async () => {
    await turnOn();
    const first = front();
    await press('b.ts');
    read.length = 0;
    await press('a.ts');
    expect([front(), read]).toEqual([first, []]);
    // It is made anew once that tab was closed.
    const others = tabs.tabs().filter((tab) => tab !== first);
    tabs.show(others, others.at(-1));
    await press('a.ts');
    expect(front().label).toMatch(/^a\.ts without comments/);
    expect(read).toEqual(['a.ts']);
  });

  it('never opens a file that was overtaken while its comments were read', async () => {
    await turnOn();
    let answer = () => {};
    answers['b.ts'] = new Promise((done) => (answer = () => done(TEXTS)));
    const slow = press('b.ts');
    await press('c.ts');
    answer();
    await slow;
    expect(opened()).toEqual(['c.ts without comments']);
    // Nor when the one after it is slow too.
    const waiting: (() => void)[] = [];
    for (const path of ['a.ts', 'b.ts']) {
      answers[path] = new Promise((done) => {
        waiting.push(() => done(TEXTS));
      });
    }
    tabs.show([], undefined);
    const both = [press('b.ts'), press('a.ts')];
    waiting.toReversed().forEach((one) => one());
    await Promise.all(both);
    expect(opened()).toEqual(['a.ts without comments']);
    // Nor after the user went to another tab.
    answers['b.ts'] = new Promise((done) => (answer = () => done(TEXTS)));
    const late = press('b.ts');
    await new Promise(setImmediate);
    const other = { ...front(), label: 'notes.md' };
    tabs.show([...tabs.tabs(), other], other);
    answer();
    await late;
    expect(opened()).toEqual([]);
  });

  it('opens a file itself when it was turned off while its comments were read', async () => {
    await turnOn();
    answers['c.ts'] = { ...TEXTS, isWhole: true };
    await press('c.ts');
    opened();
    let answer = () => {};
    answers['b.ts'] = new Promise((done) => (answer = () => done(TEXTS)));
    const slow = press('b.ts');
    await new Promise(setImmediate);
    await review.reviewer.compareWithComments();
    answer();
    await slow;
    expect(opened()).toEqual(['b.ts']);
  });

  it('goes on when the tab of the last press comes while the next file is read', async () => {
    await turnOn();
    await press('c.ts');
    /** Presses a file, and gives what answers for its comments once those are read. */
    const beginAt = async (path: string) => {
      let answer = () => {};
      answers[path] = new Promise((done) => (answer = () => done(TEXTS)));
      const pressed = press(path);
      await vi.waitFor(() => expect(read).toContain(path));
      return async () => {
        answer();
        await pressed;
      };
    };
    // The first is new, and the second has a tab that comes to the front.
    for (const [first, second] of [
      ['b.ts', 'd.ts'],
      ['a.ts', 'e.ts'],
    ] as const) {
      const tab = tabs.hold(first);
      const pressed = press(first);
      await tab.asked;
      const finish = await beginAt(second);
      tab.letGo();
      await pressed;
      await finish();
      expect(front().label).toMatch(new RegExp(`^${second} without comments`));
    }
    // Two that have their tabs already, of which only the first came to the front.
    const [one, two] = [tabs.hold('a.ts'), tabs.hold('b.ts')];
    const pressedOne = press('a.ts');
    await one.asked;
    const pressedTwo = press('b.ts');
    await two.asked;
    const finishLast = await beginAt('f.ts');
    one.letGo();
    await pressedOne;
    await finishLast();
    expect(front().label).toMatch(/^f\.ts without comments/);
    two.letGo();
    await pressedTwo;
    // Whoever goes back to that tab later has gone somewhere.
    const [last, other] = [front(), tabs.tabs()[0]!];
    tabs.show(tabs.tabs(), other);
    const finish = await beginAt('g.ts');
    tabs.show(tabs.tabs(), last);
    await finish();
    expect(front()).toBe(last);
  });

  it('offers it again in a file that was opened itself since it was turned off meanwhile', async () => {
    await turnOn();
    answers['c.ts'] = { ...TEXTS, isWhole: true };
    await press('c.ts');
    let answer = () => {};
    answers['b.ts'] = new Promise((done) => (answer = () => done(TEXTS)));
    const slow = press('b.ts');
    await new Promise(setImmediate);
    await review.reviewer.compareWithComments();
    answer();
    await slow;
    // Turned on in another tab, it is not said here that nothing is left out.
    const [own, first] = [front(), tabs.tabs()[0]!];
    tabs.show(tabs.tabs(), first);
    await review.reviewer.compareWithoutComments();
    tabs.show(tabs.tabs(), own);
    expect(buttons()).toEqual(['<!>']);
  });

  it.each([
    ['modified', { kind: 'not-judged', why: 'language' }],
    ['added', TEXTS],
    ['deleted', TEXTS],
  ] as const)(
    'has its button beside a file that was %s before anybody judged it, and turns it on and off there',
    async (status, answer) => {
      const path = `${status}.ts`;
      answers[path] = answer;
      judge = () => new Promise(() => {});
      const shown = run.getMockImplementation()!;
      const seen: string[][] = [];
      run.mockImplementation(async (command, ...rest) => {
        if (command !== 'vscode.diff') {
          return;
        }
        await shown(command, ...rest);
        seen.push(buttons());
      });
      /** Presses this file and then another one, whose tab comes first. */
      const overtake = async () => {
        const tab = tabs.hold(path);
        const slow = press(path);
        await tab.asked;
        await press('c.ts');
        tab.letGo();
        await slow;
        expect(front().label).toMatch(new RegExp(`^${status}`));
        return buttons();
      };
      expect(await overtake()).toEqual(['<!>']);
      // No button comes after the tab.
      await press('d.ts');
      expect(seen.at(-1)).toEqual(['<!>']);
      await press(path);
      await review.reviewer.compareWithoutComments();
      expect(buttons()).toEqual(['</>']);
      tabs.show([], undefined);
      expect(await overtake()).toEqual(['</>']);
      await press('f.ts');
      expect(seen.at(-1)).toEqual(['</>']);
      answers['e.ts'] = { ...TEXTS, isWhole: true };
      await press('e.ts');
      expect(seen.at(-1)).toEqual(['</>']);
      await press(path);
      await review.reviewer.compareWithComments();
      expect(buttons()).toEqual(['<!>']);
      expect(front().label).toMatch(new RegExp(`^${status}\\.ts \\(`));
    },
  );

  it('has the page mark the file in front', async () => {
    await turnOn();
    expect(review.told('opened')).toMatchObject({ of: '', path: 'a.ts' });
    await press('b.ts');
    expect(review.told('opened')).toMatchObject({ of: '', path: 'b.ts' });
  });
});
