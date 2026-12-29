import { SHOWN_FIGURE, SHOWN_SAMPLE } from '../world/pictures';
import type {
  GraphChanges,
  GraphRefs,
} from '@plumbline/core/features/graph/data';
import type { GraphCase } from '../graph/graphCase';
import { busyRepository } from '../graph/data/busyRepository';
import type { MadeUpRepository } from '../graph/data/madeUpRepository';
import { createHistory } from '../graph/data/createHistory';
import { usualRepository } from '../graph/data/usualRepository';
import { withBranches } from '../graph/data/withBranches';
import { withUpstream } from '../graph/data/withUpstream';
import { withHeadAt } from '../graph/data/withHeadAt';
import type { Scene } from './scene';

/** Commits of the usual repository, by their titles. */
const NEWEST = 'Test doors that stand open';
const SECOND = 'Tell a door from a wall by its hinges';
const PUSHED = 'Measure doors as well as walls';
const LAST_KEPT = 'Tell the tools which version of the compiler to use';
/** A merge as git has it, whose pull request has the title `Measure a wall from a photo`. */
const PHOTO = 'Merge pull request #27 from example/feature/camera';
const COMPARE_PUSHED = 'Compare with 0b6d48b “Measure doors as well as walls”';
const LONG_NAME =
  'feature/measure-the-lean-of-every-door-and-window-in-the-building-before-winter';

const graph = (
  title: string,
  text: string,
  given: Partial<GraphCase> = {},
): Scene => ({
  title: `Graph: ${title}`,
  world: { rows: [] },
  graph: { repository: usualRepository, ...given },
  expect: { anchor: 'graph', text },
});
/** What VS Code tells of the graph, at the lower right of its window. */
const noted = (
  title: string,
  text: string,
  given: Partial<GraphCase> = {},
): Scene => ({
  ...graph(title, '', given),
  expect: { anchor: 'message', text },
});
/** Types a pattern that is none. */
const PATTERN = [
  ...['Find in the graph', 'Regular expression'],
  ...['Find in the graph', 'type ('],
];
/** The status bar says something that went well. */
const said = (
  title: string,
  text: string,
  given: Partial<GraphCase> = {},
): Scene => ({
  ...graph(title, '', given),
  expect: { anchor: 'status-bar', text },
});
/** What the widths of the columns are after some presses. */
const widths = (
  title: string,
  text: string,
  presses: readonly string[] = [],
): Scene => ({
  ...graph(`widths, ${title}`, '', { presses }),
  expect: { anchor: 'graph-widths', text },
});
/** The usual repository with something else in it. */
const usualWith =
  (more: Partial<MadeUpRepository>) =>
  (now: number): MadeUpRepository => ({ ...usualRepository(now), ...more });
/** One whose newest commit is held beside its title, where a release in the same row is a click on that row. */
const withShortTitle = (now: number): MadeUpRepository => {
  const usual = usualRepository(now);
  const commits = usual.commits.map((one) =>
    one.subject === NEWEST ? { ...one, subject: 'Go' } : one,
  );
  return { ...usual, commits };
};
/** One with a commit of many words that two pull requests have. */
const withLongMessage = (now: number): MadeUpRepository => {
  const usual = usualRepository(now);
  const commits = usual.commits.map((one) =>
    one.subject === 'Write a report'
      ? {
          ...one,
          body: Array.from(
            { length: 5 },
            (_, at) =>
              `${at + 1}. A report names every wall with its lean, and says beside each how it was measured, by whom and on which day. Whoever reads it later can measure the same wall in the same way.`,
          ).join('\n\n'),
          otherPull: { number: 40, title: 'Print a report for every house' },
        }
      : one,
  );
  return { ...usual, commits };
};
const message = (
  title: string,
  text: string,
  given: Partial<GraphCase> = {},
): Scene => ({
  ...graph(title, '', {
    ...{ repository: withLongMessage, presses: ['Write a report'], ...given },
  }),
  expect: { anchor: 'graph-message', text },
});
/** One commit is to be brought from the branch that the present one follows. */
const BEHIND = usualWith({ distance: { ahead: 0, behind: 1 } });
/** The remote has that branch no more. */
const LOST = { ending: 'gone-on-remote', repository: BEHIND } as const;
/** A push from the bar, which the endings of an operation are shown with. */
const PUSH = ['Push 2 commits'];
/** The present branch follows another place, as `withUpstream` has it. */
const following =
  (name: string, at?: string) =>
  (now: number): MadeUpRepository =>
    withUpstream(usualRepository(now), name, at);
const DELETE_THERE = [
  'menu of origin/experiment/spirit-level',
  ...['Delete on Remote…', 'Delete on Remote'],
];

/** The build sets it when a real repository was collected on this machine. */
declare const HAS_REAL_GRAPH: boolean;
const REAL: readonly Scene[] = HAS_REAL_GRAPH
  ? [
      graph('a real repository', 'main', { isReal: true }),
      graph('a real repository to its end', 'main', {
        isReal: true,
        presses: ['scroll to the end'],
      }),
    ]
  : [];

const REPOSITORIES: readonly Scene[] = [
  graph('a usual repository', PHOTO),
  graph('many branches', 'main', {
    repository: (now) =>
      busyRepository(
        { name: 'house', commits: 400, beside: 9, crosses: 0.03, left: 7 },
        now,
      ),
  }),
  graph('many merges that cross', 'Merge', {
    repository: (now) =>
      busyRepository(
        { name: 'bridge', commits: 300, beside: 5, crosses: 0.35, left: 3 },
        now,
      ),
  }),
  graph('the present branch lies far below others', 'Hang the last door', {
    repository: (now) =>
      withHeadAt(
        busyRepository(
          { name: 'house', commits: 900, beside: 9, crosses: 0.03, left: 7 },
          now,
        ),
        ...([640, 'Hang the last door'] as const),
      ),
  }),
  graph('one straight line', 'Begin', {
    repository: (now) =>
      busyRepository(
        { name: 'fence', commits: 30, beside: 0, crosses: 0, left: 0 },
        now,
      ),
  }),
];

/** The usual one with six references at one commit, and a branch with a very long name. */
const crowded = (now: number): MadeUpRepository => {
  const usual = usualRepository(now);
  const { branches, tags } = usual.refs;
  const at = (title: string) =>
    usual.commits.find(({ subject }) => subject === title)?.commit ?? '';
  const branch = (name: string, commit: string) => ({
    ...{ ref: `refs/heads/${name}`, name, commit, committedAt: now },
  });
  const [newest, second] = [at(NEWEST), at(SECOND)];
  return {
    ...usual,
    refs: {
      ...usual.refs,
      branches: [
        ...branches,
        branch('release/2027.1', newest),
        branch('try/hinges', newest),
        branch(LONG_NAME, second),
      ],
      tags: [
        ...tags,
        { name: 'v0.3.0', commit: newest },
        { name: 'v0.3.0-rc.1', commit: newest },
        { name: 'nightly', commit: newest },
      ],
    },
  };
};
/** The usual one as a shallow clone has it. */
const shallow = (now: number): MadeUpRepository => {
  const usual = usualRepository(now);
  const end = usual.commits.findIndex(({ subject }) => subject === LAST_KEPT);
  const kept = usual.commits.slice(0, end + 1);
  const ids = new Set(kept.map(({ commit }) => commit));
  const isKept = ({ commit }: { readonly commit: string }) => ids.has(commit);
  return {
    ...usual,
    commits: kept.map((one, at) =>
      at === end ? { ...one, parents: [], isCut: true } : one,
    ),
    refs: {
      ...usual.refs,
      remoteBranches: usual.refs.remoteBranches.filter(isKept),
      tags: usual.refs.tags.filter(isKept),
    },
  };
};
const EMPTY: MadeUpRepository = {
  name: 'plumb',
  commits: [],
  refs: {
    head: { kind: 'unborn', name: 'main' },
    branches: [],
    remoteBranches: [],
    tags: [],
    stashes: [],
    unreadable: [],
  },
  changes: { changed: 0, untracked: 2, conflicted: 0 },
  pulls: new Map(),
};
const detached = (now: number): MadeUpRepository => {
  const usual = usualRepository(now);
  const [, , , fourth] = usual.commits.filter(({ isStash }) => !isStash);
  const head = { kind: 'detached', commit: fourth?.commit ?? '' } as const;
  return { ...usual, refs: { ...usual.refs, head } };
};

const STATES: readonly Scene[] = [
  graph('six references at one commit', '+3', { repository: crowded }),
  graph('HEAD on no branch', 'HEAD', { repository: detached }),
  graph('nearly everything is hidden', NEWEST, {
    filters: { hidesLocal: true, hidesRemote: true },
    form: { hidesTags: true, hidesStashes: true },
  }),
  {
    ...graph('the first reading goes on', '', { isReading: true }),
    expect: { anchor: 'graph-names', text: 'Reading the graph' },
  },
  graph('a repository without commits', 'No commits yet', {
    repository: () => EMPTY,
  }),
  graph('a shallow clone', 'is not in this clone', { repository: shallow }),
  graph('references that git could not read', 'could not read 2', {
    repository: (now) => {
      const usual = usualRepository(now);
      const unreadable = ['refs/heads/old/level', 'refs/tags/broken'];
      return { ...usual, refs: { ...usual.refs, unreadable } };
    },
  }),
  graph('a repository without an index', 'Optimize Repository', {
    repository: usualWith({ isUnindexed: true }),
  }),
  {
    ...graph('each name of a column stands above its texts', '', {}),
    expect: {
      anchor: 'graph-columns',
      text: 'date 0, author 0, id 0, dates whole',
    },
  },
  widths('as they are at first', 'date 172, author 130, id 72, left over 0'),
  widths('the dates take room of the titles', 'date 272, author 130, id 72', [
    'drag Width of the dates by -100',
  ]),
  widths('the titles keep their least room', 'titles 120, date', [
    'drag Width of the dates by -1200',
  ]),
  widths('the authors take room of the titles', 'date 172, author 180', [
    'drag Width of the authors by -50',
  ]),
  widths('all columns are hidden', 'date 0, author 0, id 0', [
    ...['View Options', 'Date Column', 'View Options', 'Author Column'],
    ...['View Options', 'Commit Column'],
  ]),
  widths('an arrow moves an edge', 'date 286, author 130', [
    ...['drag Width of the dates by -100', 'key ArrowLeft'],
  ]),
  widths('two presses bring the first width back', 'date 172, author 130', [
    ...['drag Width of the dates by -100', 'press twice Width of the dates'],
  ]),
  widths('a width stays when a column is hidden', 'date 272, author 0', [
    'drag Width of the dates by -100',
    ...['View Options', 'Author Column'],
  ]),
  graph('a narrow column', NEWEST, { isNarrow: true, repository: crowded }),
  {
    ...graph('a long name in a wide column', '', { repository: crowded }),
    expect: { anchor: 'graph-room', text: 'origin/feature/doors: whole' },
  },
  {
    ...graph('a long name in a narrow column', '', {
      ...{ isNarrow: true, repository: crowded },
    }),
    expect: { anchor: 'graph-room', text: 'before-winter: cut, title 146' },
  },
];

/** Writes the name of a branch with one character more than the host takes. */
const TOO_LONG_NAME = [
  ...[`menu of ${NEWEST}`, 'Create Branch…', `type ${'x'.repeat(251)}`],
];

const REPORT_MENU = 'menu of Write a report';
/** The menu of a commit, whose entries the check reads with why they are dimmed. */
const menuOf = (
  title: string,
  text: string,
  { presses = [], ...given }: Partial<GraphCase> = {},
): Scene => ({
  ...graph(title, '', { ...given, presses: [REPORT_MENU, ...presses] }),
  expect: { anchor: 'graph-menu', text },
});
const MENU_PULLS: readonly Scene[] = [
  menuOf('a menu opens the pull request', 'Open Pull Request #21\nCopy'),
  menuOf(
    'a menu waits for the pull request',
    'Open Pull Request (Looking up on GitHub)\nCopy Commit ID',
    { isSlow: true },
  ),
  // Nothing below it moves, or a press would do something else than was read.
  menuOf(
    'the pull request comes into an open menu',
    'Open Pull Request #21\nCopy Commit ID',
    {
      isSlow: true,
      presses: [
        'place of Copy Commit ID',
        'told answer',
        'place of Copy Commit ID',
      ],
    },
  ),
  menuOf(
    'a menu tells of no pull request',
    'No pull request (No pull request)',
    {
      pull: { kind: 'none' },
    },
  ),
  menuOf(
    'a menu tells that a sign-in is needed',
    'Open Pull Request (Sign-in needed · github.com)',
    {
      pull: {
        ...{ kind: 'unknown', circumstance: 'auth-required' },
        host: 'github.com',
      },
    },
  ),
  menuOf(
    'a menu asks GitHub only when it is pressed',
    'Look Up Pull Request\nCopy Commit ID',
    { pull: { kind: 'unasked' } },
  ),
  menuOf(
    'a pull request was looked up from a menu',
    'Open Pull Request #21\nCopy Commit ID',
    { pull: { kind: 'unasked' }, presses: ['Look Up Pull Request'] },
  ),
];

const PICKED: readonly Scene[] = [
  graph('a commit is told of below its row', 'hinges are now looked for', {
    presses: [SECOND],
  }),
  graph('a commit inside of a merged branch', '#21 merged', {
    presses: ['Write a report'],
  }),
  {
    ...graph('the title of a commit is not told again', '', {
      presses: ['Read the measures of a laser (#33)'],
    }),
    // The number stands in front of the state only behind a title.
    expect: { anchor: 'graph', text: '#33 merged', isAbsent: true },
  },
  graph('a commit inside of an open pull request', 'opened ', {
    presses: [PUSHED],
  }),
  // Its row has another number by then, which the user is told.
  noted('a commit is pressed while others come', 'Please press once more', {
    presses: ['press Write a report while told reload +2'],
  }),
  graph('a button of the details is pressed while they come', '#21 merged', {
    presses: [
      'Write a report',
      'press Copy Commit ID while told piece',
      'press by Space Copy Commit ID while told piece',
    ],
  }),
  // The list has it at another place by then.
  noted(
    'a file is pressed while other files come',
    'the product does open-change with src/measure/wall.ts',
    {
      presses: [
        'Write a report',
        'press src/measure/wall.ts, modified while told fewer files',
      ],
    },
  ),
  graph('the menu of a commit', 'Copy Commit ID', {
    presses: ['menu of Read a photo'],
  }),
  graph('the menu of a commit at the bottom', 'v0.1.0', {
    presses: ['menu of Tell whether a wall stands true'],
  }),
  graph('the menu of a branch', 'Delete…', { presses: ['menu of main'] }),
  graph('found', '1 of', {
    presses: ['Find in the graph', 'type wall'],
  }),
  {
    ...graph('the letters that were found', '', {
      presses: ['Find in the graph', 'type WALL'],
    }),
    expect: { anchor: 'graph-found', text: 'found wall' },
  },
  {
    ...graph('the letters of an id that were found', '', {
      presses: ['Find in the graph', 'type fd0a'],
    }),
    expect: { anchor: 'graph-found', text: 'found fd0a' },
  },
  graph('nothing found', 'No results', {
    presses: ['Find in the graph', 'type zebra'],
  }),
  graph('found in a narrow column', '1 of', {
    isNarrow: true,
    presses: [
      ...['Find in the graph', 'place of Next match', 'type wall'],
      'place of Next match',
    ],
  }),
  graph('a bad pattern in a narrow column', 'Invalid pattern', {
    isNarrow: true,
    presses: PATTERN,
  }),
  graph('a bad pattern', 'Invalid pattern', { presses: PATTERN }),
  {
    ...graph('the letters are plain once the search is closed', '', {
      presses: [
        ...['Find in the graph', 'type wall', 'key Escape'],
        'focus is Commits',
      ],
    }),
    expect: { anchor: 'graph-found', text: 'no letters' },
  },
  graph('the search opens with its last words', '1 of', {
    presses: [
      ...['Find in the graph', 'type wall', 'Close (Escape)'],
      'key ControlOrMeta+f',
    ],
  }),
  graph('a found row at the top is not behind the search', '1 of', {
    isNarrow: true,
    presses: ['Find in the graph', 'type stand open'],
  }),
  {
    ...graph('the search is closed at first', ''),
    expect: { anchor: 'graph-names', text: 'textbox "Find"', isAbsent: true },
  },
];

const ARRANGED: readonly Scene[] = [
  graph('a commit is held over another one', 'Squash into', {
    presses: [`hold ${NEWEST} over ${SECOND}`],
  }),
  graph('a commit is held between two', 'Move between', {
    presses: [`hold ${NEWEST} above ${PUSHED}`],
  }),
  graph('a commit is held above the newest', 'Move above', {
    presses: [`hold ${SECOND} above ${NEWEST}`],
  }),
  graph('a commit is held where it is', 'It is here already', {
    presses: [`hold ${NEWEST} above ${SECOND}`],
  }),
  graph('a squash is confirmed', 'Squash 2 commits into one?', {
    presses: [`hold ${NEWEST} over ${SECOND}`, 'drop'],
  }),
  graph('a squash with a pushed commit is confirmed', 'on the remote already', {
    presses: [`hold ${SECOND} over ${PUSHED}`, 'drop'],
  }),
  graph('a long message is shown from its title on', 'Squash 2 commits', {
    repository: usualWith({
      message: `Test every door\n\n${'It says why, in a line so long that the field has to wrap it. '.repeat(12)}`,
    }),
    presses: [`hold ${NEWEST} over ${SECOND}`, 'drop', 'title in Message'],
  }),
  said('the search stays where it is after a squash', 'Squashed the commits', {
    presses: [
      ...['place of Find in the graph', `hold ${NEWEST} over ${SECOND}`],
      ...['drop', 'Squash', 'place of Find in the graph'],
    ],
  }),
  {
    ...graph(
      'nothing in the details moves when the font of the icons comes',
      '',
      {
        presses: ['Write a report'],
      },
    ),
    expect: { anchor: 'graph-icons', text: 'icons: nothing moves' },
  },
  graph('the icons stay where they are while their font comes', NEWEST, {
    presses: [
      ...['place of Fetch from all remotes', 'place of Pull'],
      ...['place of Refresh', 'the icons lose their font'],
      ...['place of Fetch from all remotes', 'place of Pull'],
      'place of Refresh',
    ],
  }),
  graph('the icons stay where they are after a push', NEWEST, {
    presses: [
      ...['place of Fetch from all remotes', 'place of Pull'],
      ...['place of Refresh', 'focus on Refresh', 'told pushed'],
      ...['place of Fetch from all remotes', 'place of Pull'],
      'place of Refresh',
    ],
  }),
  {
    ...graph('no branch is checked out', '', { repository: detached }),
    expect: {
      anchor: 'graph-names',
      text: 'button "Push: no branch is checked out" [disabled]',
    },
  },
  {
    ...graph('nothing is pulled without a branch', '', {
      repository: detached,
    }),
    expect: {
      anchor: 'graph-names',
      text: 'button "Pull: no branch is checked out" [disabled]',
    },
  },
  graph('the icons stay where they are without a branch', NEWEST, {
    presses: [
      ...['place of Fetch from all remotes', 'place of Refresh'],
      ...['focus on Push 2 commits', 'told detached'],
      ...['focus is Refresh', 'place of Fetch from all remotes'],
      'place of Refresh',
    ],
  }),
  graph('the arrows of the search stay where they are', '1 of', {
    presses: [
      ...['Find in the graph', 'place of Find in the graph'],
      ...['place of Next match', 'type wall'],
      ...['place of Find in the graph', 'place of Next match'],
    ],
  }),
  // The host drops a longer one without a word, so the field takes no more.
  {
    ...graph('a search ends at its limit', '', {
      presses: ['Find in the graph', `type ${'x'.repeat(201)}`],
    }),
    expect: {
      anchor: 'graph-names',
      text: 'x'.repeat(201),
      isAbsent: true,
    },
  },
  graph(
    'a name that is too long is told',
    'Too long: 251 characters, at most 250',
    { presses: TOO_LONG_NAME },
  ),
  {
    ...graph('a name that is too long is not taken', '', {
      presses: TOO_LONG_NAME,
    }),
    expect: { anchor: 'graph-names', text: 'button "Create" [disabled]' },
  },
  {
    ...graph('a name that was too long is taken once it is shorter', '', {
      presses: [...TOO_LONG_NAME, 'key Backspace'],
    }),
    expect: { anchor: 'graph', text: 'Too long', isAbsent: true },
  },
  graph(
    'a message that is too long is told',
    'Too long: 100001 characters, at most 100000',
    {
      repository: usualWith({ message: 'x'.repeat(100_001) }),
      presses: [`hold ${NEWEST} over ${SECOND}`, 'drop'],
    },
  ),
  {
    ...graph('commits wait to be pulled and pushed', '', {
      repository: usualWith({ distance: { ahead: 1234, behind: 12 } }),
    }),
    expect: { anchor: 'graph-names', text: 'button "Push 1234 commits"' },
  },
  graph('nothing is there to pull or push', NEWEST, {
    repository: usualWith({ distance: { ahead: 0, behind: 0 } }),
  }),
  {
    ...graph('nothing is there to undo', '', {}),
    expect: {
      anchor: 'graph-names',
      text: 'button "Nothing to undo" [disabled]',
    },
  },
  said('the last squash is undone in the bar', 'Took the last change back', {
    presses: [
      ...[`hold ${NEWEST} over ${SECOND}`, 'drop', 'Squash'],
      ...['Undo the squash', 'focus is Refresh'],
    ],
  }),
  said('commits were squashed', 'Squashed the commits (was ', {
    presses: [`hold ${NEWEST} over ${SECOND}`, 'drop', 'Squash'],
  }),
];

/** A branch with twelve commits that came in by one pull request, below the newest commit. */
const longPull = (now: number): MadeUpRepository => {
  const { commit, fork, merge, pull, take, branch, remote, tip } =
    createHistory(now - 30 * 86_400);
  commit('main', 'Begin', 'Ann Example');
  fork('long', 'main');
  const parts = ['roof', 'wall', 'floor', 'door', 'window', 'stairs'];
  parts.forEach((part) => {
    commit('long', `Measure the ${part}`, 'Bo Sample', 9);
    commit('long', `Test the measures of the ${part}`, 'Bo Sample', 6);
  });
  commit('main', 'Update the tools (#40)', 'Cho Placeholder', 5);
  pull(tip('main'), { number: 40, state: 'merged' });
  const subject = 'Merge pull request #41 from example/feature/house';
  const merged = merge('main', 'long', subject, 'Ann Example', 8);
  const title = 'Measure a whole house';
  pull(merged, { number: 41, state: 'merged', title });
  commit('main', 'Name the house in the report', 'Ann Example', 30);
  branch('main', tip('main'));
  remote('main', tip('main'));
  return {
    ...{ name: 'house', ...take('main') },
    changes: { changed: 0, untracked: 0, conflicted: 0 },
  };
};
/** The page after the host was asked for a commit, as from the hover: which row is picked, and where it is. */
const sought = (
  title: string,
  text: string,
  { presses = [], ...given }: Partial<GraphCase>,
): Scene => ({
  ...graph(title, '', { ...given, presses: [ON_LIST, ...presses] }),
  expect: { anchor: 'graph-picked', text },
});
/** Where the keys are before another view names a commit. */
const ON_LIST = 'focus on Commits';
const LADDER = 'Lean a ladder against the wall';
const SOUGHT: readonly Scene[] = [
  sought(
    'a commit that another view named',
    'Write a report, in sight, open, 33% down, has the keys',
    { presses: ['focus on Refresh', 'told seek Write a report'] },
  ),
  sought('a commit that another view named again', 'open, 33% down', {
    presses: [
      ...['told seek Write a report', 'wheel by 400'],
      'told seek Write a report',
    ],
  }),
  {
    ...graph('the picture of the author in the details of a commit', '', {
      presses: ['Write a report'],
    }),
    expect: { anchor: 'picture', text: SHOWN_SAMPLE },
  },
  {
    ...message(
      'a picture that comes leaves the message as the user left it',
      '',
      {
        presses: [
          ...['Write a report', 'told figure', 'Show all'],
          ...['scroll the message to 30', 'told picture'],
          ...['the message is at 30', 'focus is Show less'],
          'scroll the message to 0',
        ],
      },
    ),
    expect: { anchor: 'picture', text: SHOWN_SAMPLE },
  },
  {
    ...graph('the picture of an author that cannot be loaded', '', {
      presses: ['Measure windows'],
    }),
    expect: { anchor: 'picture', text: SHOWN_FIGURE },
  },
  {
    ...graph('the details of a commit lead to no graph', '', {
      presses: ['Write a report'],
    }),
    expect: { anchor: 'graph-names', text: 'Show in Graph', isAbsent: true },
  },
  sought(
    'a commit that another view named while words are looked for',
    'Write a report, in sight, open, 33% down, has the keys',
    {
      presses: [
        ...['Find in the graph', 'type ladder', 'told open at Write a report'],
      ],
    },
  ),
  graph('a commit that is waited for', 'Looking for commit 0123456', {
    presses: [ON_LIST, 'told seek later'],
  }),
  ...['Cancel', 'wheel by 100', NEWEST].map((press): Scene => ({
    ...graph(`a commit is not waited for after ${press}`, '', {
      presses: [ON_LIST, 'told seek later', press],
    }),
    expect: { anchor: 'graph', text: 'Looking for', isAbsent: true },
  })),
  noted('a commit that the filters hide', 'Clear Filters and Show', {
    filters: { hidesLocal: true },
    presses: [ON_LIST, `told seek ${LADDER}`],
  }),
  sought('a commit that the filters hid', `${LADDER}, in sight, open`, {
    filters: { hidesLocal: true },
    presses: [`told seek ${LADDER}`, 'beside the note Clear Filters and Show'],
  }),
  {
    ...graph('a filter is chosen before the others are cleared', '', {
      ...{ isSlow: true, filters: { hidesLocal: true } },
      presses: [
        ...[ON_LIST, `told seek ${LADDER}`],
        ...['beside the note Clear Filters and Show', 'Hide remote'],
        'told answer',
      ],
    }),
    expect: {
      ...{ anchor: 'graph-names', isAbsent: true },
      text: 'button "Hide local" [pressed]',
    },
  },
  noted('a commit that is not in this clone', '0123456 is not in this clone', {
    presses: [ON_LIST, 'told seek nothing'],
  }),
];
const PICKS: readonly Scene[] = [
  graph('commits that lie apart are picked', '2 commits picked', {
    presses: [NEWEST, `add ${PUSHED}`],
  }),
  noted('a commit of another branch is not picked', 'can be picked together', {
    presses: [NEWEST, `add ${SECOND}`, 'add Measure windows'],
  }),
  graph('commits that lie apart are joined', 'Will lie above it', {
    presses: [NEWEST, `add ${PUSHED}`, 'Squash 2 Commits…'],
  }),
  graph('a pressed row stays while another one closes', '#21 merged', {
    presses: [
      // Details make the list long enough to scroll; those of a row above close while one below opens.
      ...['Measure windows', 'scroll by 240'],
      ...['in place Refuse a height below zero', 'in place Measure windows'],
      'in place Measure windows',
      'Write a report',
    ],
  }),
  graph('nothing lies over the files', 'file-0.txt', {
    presses: ['Write a report', 'told many files', '7 files in sight'],
  }),
  graph('the files of a commit as a list', 'src/measure/__tests__', {
    presses: ['Write a report', 'View as List'],
  }),
  {
    ...graph('a folder of a commit is folded', '', {
      presses: ['Write a report', 'src/measure'],
    }),
    expect: { anchor: 'graph', text: 'hinge.ts', isAbsent: true },
  },
  graph('a folder is unfolded by a key', 'hinge.ts', {
    presses: ['Write a report', 'src/measure', 'key ArrowRight'],
  }),
  graph('the files in a narrow column', 'file-0.txt', {
    isNarrow: true,
    presses: ['Write a report', 'told many files', '3 files in sight'],
  }),
  graph('a pull request of twelve commits', 'Measure a whole house', {
    repository: longPull,
    presses: ['Measure the stairs'],
  }),
  graph('two commits are compared', 'Changes between', {
    presses: [
      ...[`menu of ${PUSHED}`, 'Select for Compare'],
      ...[`menu of ${NEWEST}`, COMPARE_PUSHED],
    ],
  }),
  {
    ...graph('a column is hidden', '', {
      presses: ['View Options', 'Author Column'],
    }),
    expect: { anchor: 'graph', text: 'Cho Placeholder', isAbsent: true },
  },
  graph('what is shown of the graph', 'First Parent Only', {
    presses: ['View Options'],
  }),
  graph('details in a narrow column', '#21 merged', {
    isNarrow: true,
    presses: ['Write a report'],
  }),
  {
    // The keys stand beside the picked commit, whose title the question must not have.
    ...graph('a menu beside what is picked', '', {
      presses: [
        ...[NEWEST, 'key Escape', 'key ControlOrMeta+ArrowDown'],
        ...['key Shift+F10', 'Check Out Commit…'],
      ],
    }),
    expect: { anchor: 'graph', text: 'Check out a93a122' },
  },
  message(
    'a long message leaves room for what stands below it',
    'stands, Show all, the end is in sight',
  ),
  message(
    'a long message in a narrow column',
    'stands, Show all, the end is in sight',
    { isNarrow: true },
  ),
  message('a long message is shown whole', 'scrolls, Show less', {
    presses: ['Write a report', 'Show all', 'focus is Show less'],
  }),
  message(
    'a long message is folded again',
    'stands, Show all, the end is in sight',
    { presses: ['Write a report', 'Show all', 'Show less'] },
  ),
  message(
    'a short message needs no button',
    'stands, no button, the end is in sight',
    { repository: usualRepository },
  ),
  graph('the menu of a changed file', 'Copy Path', {
    presses: ['Write a report', 'key Tab', 'menu of docs/manual.md, modified'],
  }),
  {
    ...graph('the details are closed by their button', '', {
      presses: ['Write a report', 'Close'],
    }),
    expect: { anchor: 'graph', text: '#21 merged', isAbsent: true },
  },
];

/** What a user does without the pointer, or with a press of the bar. */
const BY_KEYS: readonly Scene[] = [
  graph('two commits are picked by keys', 'Squash 2 Commits…', {
    presses: ['Go to “feature/doors”', 'key Shift+ArrowDown', 'key Shift+F10'],
  }),
  graph('a commit is moved by keys', 'Move the commit on “feature/doors”?', {
    presses: ['Go to “feature/doors”', 'key Alt+ArrowDown'],
  }),
  graph('a commit is told of by keys', 'hinges are now looked for', {
    presses: ['Go to “feature/doors”', 'key Enter'],
  }),
  graph('a branch was switched to', 'Switched to “main”', {
    presses: ['menu of main', 'Switch'],
  }),
  {
    ...graph('remote branches are hidden by a press', '', {
      presses: ['Hide remote'],
    }),
    expect: { anchor: 'graph', text: 'origin/main', isAbsent: true },
  },
  {
    ...graph('what a screen reader is told of a row', '', {}),
    expect: {
      anchor: 'graph-names',
      text: 'option "Current branch “feature/doors”, Test doors that stand open',
    },
  },
];

const TWO = [NEWEST, `add ${SECOND}`];
const SQUASH_TWO = 'Squash 2 Commits…';
/** The newest commit is the one that is picked, as a screen reader is told it. */
const NEWEST_PICKED =
  'Test doors that stand open, Ann Example, 20ed660" [selected]';
/** Finds the button with the id of the newest commit, which only its own details have. */
const NEWEST_OPEN = 'place of 20ed660';
/** What the host tells by itself while the user is in the middle of something. */
const READ_AGAIN: readonly Scene[] = [
  noted('a drag ends when the graph changes', 'changed while you dragged', {
    repository: withShortTitle,
    presses: ['hold Go over Go', 'told reload +2', 'drop'],
  }),
  {
    ...graph('a drag that is given up opens nothing', '', {
      repository: withShortTitle,
      presses: ['hold Go over Go', 'key Escape', 'drop'],
    }),
    expect: { anchor: 'graph', text: 'hinges are now looked', isAbsent: true },
  },
  {
    // The key opens and closes the row that is picked, which is the open one as before the drag.
    ...graph('a drag that moves nothing leaves what was picked', '', {
      repository: withShortTitle,
      presses: [SECOND, 'hold Go over Go', 'drop', 'key Enter'],
    }),
    expect: { anchor: 'graph', text: 'hinges are now looked', isAbsent: true },
  },
  {
    ...graph('a drag that is given up leaves what was picked', '', {
      repository: withShortTitle,
      presses: [SECOND, 'hold Go over Go', 'key Escape', 'drop', 'key Enter'],
    }),
    expect: { anchor: 'graph', text: 'hinges are now looked', isAbsent: true },
  },
  {
    ...graph('a move that is not agreed to leaves what was picked', '', {
      presses: [
        ...[NEWEST, `hold ${SECOND} above ${NEWEST}`, 'drop', 'Cancel'],
        NEWEST_OPEN,
      ],
    }),
    expect: { anchor: 'graph-names', text: NEWEST_PICKED },
  },
  {
    ...graph('a drag that the graph ends leaves what was picked', '', {
      presses: [
        ...[NEWEST, `hold ${SECOND} above ${NEWEST}`, 'told reload +2'],
        ...['drop', NEWEST_OPEN],
      ],
    }),
    expect: { anchor: 'graph-names', text: NEWEST_PICKED },
  },
  {
    ...graph('other words are typed before their answer', '', {
      isSlow: true,
      presses: ['Find in the graph', 'type door', 'told answer', 'type s x'],
    }),
    expect: { anchor: 'graph', text: '1 of 4', isAbsent: true },
  },
  graph('another repository is searched for the same words', '1 of 4', {
    presses: ['Find in the graph', 'type door', 'told opened'],
  }),
  graph('a reload that moves nothing does not touch the list', 'Merge', {
    repository: (now) =>
      busyRepository(
        { name: 'house', commits: 400, beside: 9, crosses: 0.03, left: 7 },
        now,
      ),
    presses: ['scroll by 900', 'unmoved by reload'],
  }),
  {
    ...graph('the first search goes on', '', {
      isSlow: true,
      presses: ['Find in the graph', 'type door'],
    }),
    expect: { anchor: 'graph-names', text: 'Reading the titles' },
  },
  graph('the first search has ended', '1 of 4', {
    isSlow: true,
    presses: ['Find in the graph', 'type door', 'told answer'],
  }),
  graph(
    'a comparison names what was pressed',
    '20ed660 Test doors that stand open',
    {
      isSlow: true,
      presses: [
        ...[`menu of ${PUSHED}`, 'Select for Compare'],
        ...[`menu of ${NEWEST}`, COMPARE_PUSHED],
        ...['told reload +2', 'told answer', 'focus on Close'],
      ],
    },
  ),
  graph('files that come later', 'manual.md', {
    isSlow: true,
    presses: ['Write a report', 'told answer'],
  }),
  {
    ...graph('files of a commit that is not open', '', {
      presses: ['Write a report', 'told no files', 'told files of another'],
    }),
    expect: { anchor: 'graph', text: 'manual.md', isAbsent: true },
  },
  {
    ...graph('the menu of a file finds it in another list', '', {
      presses: [
        ...['Write a report', 'menu of src/measure/hinge.ts, added'],
        ...['told fewer files', 'Copy Path'],
      ],
    }),
    expect: {
      anchor: 'message',
      text: 'does copy-path with src/measure/hinge.ts',
    },
  },
  noted('the menu of a file that left the list', 'not among the changed ones', {
    presses: [
      ...['Write a report', 'menu of docs/manual.md, modified'],
      ...['told no files', 'Copy Path', 'focus is Close'],
    ],
  }),
  graph('the commit goes away under the menu of its file', SECOND, {
    presses: [
      ...[NEWEST, 'menu of src/measure/wall.ts, modified'],
      ...['told reload -1', 'key Escape'],
    ],
  }),
  graph('the keys stay on their file in another list', SECOND, {
    presses: [
      ...['Write a report', 'focus on src/measure/hinge.ts, added'],
      ...['told fewer files', 'focus is src/measure/hinge.ts, added'],
    ],
  }),
  graph('the open commit goes away and others come', SECOND, {
    presses: [
      ...[NEWEST, 'scroll by 150'],
      'told reload -1 +5, in place Read the measures of a laser (#33)',
    ],
  }),
  graph('what is open stands below the first rows', 'now looked for on both', {
    firstRows: 2,
    presses: ['Write a report', 'told reload +2'],
  }),
  graph('what is open is not what is picked', 'now looked for on both', {
    firstRows: 14,
    // A press on the name of a branch picks its commit and opens nothing.
    presses: ['Write a report', 'main', 'told reload +2'],
  }),
  graph('what is picked stands below the first rows', '2 commits picked', {
    firstRows: 2,
    presses: [...TWO, 'told reload +2'],
  }),
  graph(
    'a commit of others is picked below the first rows',
    'now looked for on both',
    {
      firstRows: 14,
      presses: [
        ...['Write a report', 'focus on Close', 'key Escape'],
        ...['told reload +2', 'key Enter'],
      ],
    },
  ),
  graph('a button of the picked ones keeps the focus at a reload', 'Oil the', {
    presses: [
      ...[...TWO, `focus on ${SQUASH_TWO}`, 'told reload +2'],
      `focus is ${SQUASH_TWO}`,
    ],
  }),
  graph('a button of the picked ones keeps the focus', '2 commits picked', {
    presses: [
      ...[...TWO, `focus on ${SQUASH_TWO}`, 'told own'],
      `focus is ${SQUASH_TWO}`,
    ],
  }),
  graph('another repository comes while some are picked', NEWEST, {
    presses: [...TWO, `focus on ${SQUASH_TWO}`, 'told opened'],
  }),
  graph('another repository comes under a question', NEWEST, {
    presses: ['menu of main', 'Delete…', 'told opened'],
  }),
  graph('a button of the details keeps the focus', 'now looked for on both', {
    presses: [
      ...['Write a report', 'focus on Copy Commit ID', 'told piece'],
      'focus is Copy Commit ID',
    ],
  }),
  graph(
    'an open row stays in its place at a reload',
    'now looked for on both',
    {
      presses: [
        NEWEST,
        `told reload +2, in place ${NEWEST}`,
        `told reload -2, in place ${NEWEST}`,
      ],
    },
  ),
  graph('what runs stays in sight when another run ends', 'Cancel', {
    ending: 'runs',
    presses: [...PUSH, 'told other run', 'focus on Cancel'],
  }),
  noted(
    'one of two picked commits went away',
    'picked commits are not in the graph any more',
    {
      presses: [...TWO, 'told reload -1'],
    },
  ),
];

/** Two branches that were picked, which are shown alone. */
const ONLY_TWO = {
  onlyBranches: ['refs/heads/feature/doors', 'refs/heads/main'],
};
/** The list of branches below its button, in a repository with several dozen. */
const BRANCHES = 'Branches to show';
const branches = (
  title: string,
  presses: readonly string[],
  {
    expect,
    more = 0,
    ...given
  }: Partial<GraphCase> & {
    readonly expect?: Scene['expect'];
    readonly more?: number;
  } = {},
): Scene => ({
  ...graph(`the list of branches, ${title}`, '', {
    repository: (now) => withBranches(usualRepository(now), more),
    ...{ presses, ...given },
  }),
  expect: expect ?? { anchor: 'graph-names', text: `listbox "${BRANCHES}"` },
});
const CLOSED_LIST = {
  expect: { anchor: 'graph-names', text: 'listbox "Branches', isAbsent: true },
} as const;
const says = (text: string) => ({ expect: { anchor: 'graph', text } }) as const;
const CURRENT = 'feature/doors, current';
const ROOF = 'fix/roof, also on origin';
const FIRST_LINES = `${CURRENT} | chore/tools, also on origin | docs/manual, also on origin`;
const CHOOSING_BRANCHES: readonly Scene[] = [
  branches('none is chosen', [
    BRANCHES,
    `the list is ✓ All branches | — | ${FIRST_LINES}`,
  ]),
  branches('two are chosen', [
    ...[BRANCHES, `choose ${CURRENT}`, 'choose main'],
    `the list is All branches | — | ✓ ${FIRST_LINES}`,
  ]),
  branches('a word is typed', [
    ...[BRANCHES, 'type door'],
    `the list is ${CURRENT} | feature/measure-the-lean-of-every-door-and-window-before-winter, also on origin | — | origin/feature/doors`,
  ]),
  branches('it is opened again', [
    ...[BRANCHES, `choose ${ROOF}`, 'choose origin/main', 'key Escape'],
    BRANCHES,
    `the list is All branches | — | ${CURRENT} | ✓ ${ROOF} | ✓ origin/main | — | chore/tools, also on origin`,
  ]),
  branches('what is let go of stays until it is opened again', [
    ...[BRANCHES, `choose ${ROOF}`, 'choose main', BRANCHES, BRANCHES],
    `choose ${ROOF}`,
    `the list is All branches | — | ${CURRENT} | ${ROOF} | ✓ main | — | chore`,
    ...['key Escape', BRANCHES],
    `the list is All branches | — | ${CURRENT} | ✓ main | — | chore`,
    ...['choose All branches', 'key Escape', BRANCHES],
    `the list is ✓ All branches | — | ${FIRST_LINES}`,
  ]),
  branches(
    'a word leaves the order as it was',
    [
      ...[BRANCHES, `choose ${ROOF}`, 'key Escape', BRANCHES, 'type fix'],
      `the list is ✓ ${ROOF} | — | fix/negative-height, also on origin | fix/rounding`,
      ...['key Backspace', 'key Backspace', 'key Backspace'],
      `the list is All branches | — | ${CURRENT} | ✓ ${ROOF} | — | chore`,
    ],
    says('1 branch'),
  ),
  branches(
    'nothing has the word',
    [BRANCHES, 'type cellar'],
    says('No branch has'),
  ),
  branches(
    'it is used by the keys',
    [
      ...[BRANCHES, 'type origin/fix/ro', 'key ArrowDown', 'key Enter'],
      'the list is fix/roof, also on origin | ✓ fix/rounding, also on origin',
      ...['key ArrowUp', 'key Enter'],
      'the list is ✓ fix/roof, also on origin | ✓ fix/rounding, also on origin',
      ...['key Escape', `focus is ${BRANCHES}`],
    ],
    CLOSED_LIST,
  ),
  branches(
    'a press elsewhere closes it',
    [BRANCHES, 'Round the lean to one digit'],
    CLOSED_LIST,
  ),
  branches('its button closes it', [BRANCHES, BRANCHES], CLOSED_LIST),
  // The button is dimmed for a moment then, and the keys must not go to the filter beside it.
  branches(
    'another repository comes while it is open',
    [BRANCHES, 'told opened', 'focus is Commits'],
    CLOSED_LIST,
  ),
  branches(
    'another repository comes after it was closed',
    [BRANCHES, 'key Escape', 'told opened', 'focus is Commits'],
    CLOSED_LIST,
  ),
  branches(
    'a branch parts from its remote and meets it again',
    [
      ...[BRANCHES, `choose ${ROOF}`, 'type roof'],
      ...[
        'told origin/fix/roof parts',
        'the list is ✓ fix/roof | — | ✓ origin/fix/roof',
      ],
      ...['told origin/fix/roof meets', `the list is ✓ ${ROOF}`],
      'told origin/fix/roof parts',
    ],
    says('2 branches'),
  ),
  branches('one of two that have met is chosen', [
    ...[BRANCHES, 'choose origin/main', 'told origin/main meets', 'type main'],
    ...['the list is ✓ main, also on origin', 'choose main, also on origin'],
    ...['key Escape', BRANCHES],
    'the list is ✓ All branches',
  ]),
  branches('others come and go', [
    ...[BRANCHES, 'choose main', 'told branch +attic, main stays in the list'],
    `the list is All branches | — | ${CURRENT} | attic | chore/tools`,
    ...['told branch -main', 'told branch -attic'],
    `the list is ✓ All branches | — | ${FIRST_LINES}`,
  ]),
  branches('another one comes during a press', [
    ...[BRANCHES, `choose ${ROOF} while told branch +attic`],
    `the list is All branches | — | ${CURRENT} | attic | chore/tools`,
  ]),
  branches('no branch is checked out', [
    ...[ON_LIST, 'told detached', BRANCHES],
    'the list is ✓ All branches | — | chore/tools',
  ]),
  branches('the pointer is on a line', [
    ...[BRANCHES, 'point at main and see it stand out'],
  ]),
  branches('Enter is held', [
    ...[BRANCHES, 'type main', 'hold the key Enter', 'the list is ✓ main'],
  ]),
  branches('what was found first goes away', [
    ...[BRANCHES, 'type main', 'told branch -main', 'key Enter'],
    'the list is ✓ origin/main',
  ]),
  branches(
    'it is opened again before the host has answered',
    [
      ...[BRANCHES, 'choose main', 'key Escape', BRANCHES],
      `the list is All branches | — | ${CURRENT} | ✓ main | — | chore`,
      ...[`choose ${ROOF}`, 'told answer', 'type main'],
      ...['the list is ✓ main', 'key Escape', BRANCHES, 'type roof'],
      `the list is ✓ ${ROOF}`,
    ],
    { isSlow: true, ...says('2 branches') },
  ),
  branches(
    'its button says what was chosen before the host has answered',
    [BRANCHES, 'choose main'],
    { isSlow: true, ...says('1 branch') },
  ),
  branches(
    'one that is gone is let go of by a press in the menu of the view',
    [
      ...[BRANCHES, 'choose main', `choose ${ROOF}`, 'key Escape'],
      ...['told branch -main', 'View Options', 'Hide Tags'],
      'told branch +main',
    ],
    says('1 branch'),
  ),
  branches(
    'the host refuses what was chosen',
    [
      ...[BRANCHES, 'choose main', 'told refusal'],
      `the list is ✓ All branches | — | ${CURRENT}`,
    ],
    { isSlow: true, ...says('All branches') },
  ),
  branches('nothing is known yet', [], {
    isReading: true,
    expect: {
      anchor: 'graph-names',
      text: `button "${BRANCHES}: the graph is still being read" [disabled]`,
    },
  }),
  branches(
    'the line under the pointer gets another name',
    [
      ...[BRANCHES, 'point at archive/30, also on origin'],
      'told branch +attic and -archive/30, archive/3, also on origin stays in the list',
    ],
    { more: 60 },
  ),
  branches('the window becomes small', [
    ...[BRANCHES, 'window of 420 by 320', 'the list is in the window'],
  ]),
  branches('a small window', [
    ...['window of 420 by 320', BRANCHES, 'the list is in the window'],
  ]),
  branches(
    'a thousand',
    [BRANCHES, BRANCHES, 'the list opens and is searched within 100 ms'],
    { more: 1000, ...CLOSED_LIST },
  ),
];
const RESTING: readonly Scene[] = [
  {
    ...graph('two filters are chosen before the host has answered', '', {
      ...{
        isSlow: true,
        presses: ['Hide local', 'Hide remote', 'told answer'],
      },
    }),
    expect: { anchor: 'graph-names', text: 'button "Hide local" [pressed]' },
  },
  {
    ...graph('the filters rest while branches are picked', '', {
      form: ONLY_TWO,
    }),
    expect: { anchor: 'graph-names', text: 'button "Hide local" [disabled]' },
  },
  {
    ...graph('the stashes rest while branches are picked', '', {
      ...{ form: ONLY_TWO, presses: ['View Options'] },
    }),
    expect: {
      anchor: 'graph-names',
      text: 'menuitemcheckbox "Hide Stashes" [disabled]',
    },
  },
];

const COLORED: readonly Scene[] = [
  {
    ...graph('names have the color of their line', ''),
    expect: { anchor: 'graph-labels', text: ': like its line' },
  },
  {
    ...graph('no name has the color of another line', ''),
    expect: { anchor: 'graph-labels', text: 'unlike', isAbsent: true },
  },
];

const CONFIRMED: readonly Scene[] = [
  graph('a merged branch is deleted', 'it is the default branch there', {
    presses: ['menu of main', 'Delete…'],
  }),
  graph('a branch that is not merged is deleted', 'It is not merged', {
    presses: ['menu of try/ladders', 'Delete…'],
  }),
  graph('a branch is deleted on the remote', 'It is at', {
    presses: ['menu of origin/experiment/spirit-level', 'Delete on Remote…'],
  }),
  graph('a hard reset', 'and discard changes?', {
    presses: [
      `menu of ${PUSHED}`,
      'Reset “feature/doors” to Here…',
      // By the keys through all ways. A press on the one that is on changes nothing, but waits until it was read.
      ...['Keep all, staged', 'Keep all, staged', 'key ArrowRight'],
      ...['Keep all, not staged', 'key ArrowRight'],
    ],
  }),
];

const NAMED: readonly Scene[] = [
  graph('a branch is named', 'Create a branch at', {
    presses: ['menu of Read a photo', 'Create Branch…'],
  }),
  graph('a branch was created', 'Created “try/photos”', {
    presses: [
      ...['menu of Read a photo', 'Create Branch…'],
      ...['type try/photos', 'key Enter'],
    ],
  }),
  graph('a name is taken', 'This name is taken', {
    presses: [
      ...['menu of Read a photo', 'Create Branch…'],
      ...['type main', 'key Enter'],
    ],
  }),
  graph('a remote branch is named here', 'Creates a branch here', {
    presses: ['menu of origin/experiment/spirit-level', 'Switch…'],
  }),
];

/** The usual one with `origin/try/ladders` beside the local branch of that name, which is like this besides. */
const besideLadders =
  (more: Partial<GraphRefs['branches'][number]> = {}) =>
  (now: number): MadeUpRepository => {
    const usual = usualRepository(now);
    const { branches, remoteBranches } = usual.refs;
    const { at: committedAt = 0, commit = '' } =
      usual.commits.find(
        ({ subject }) => subject === 'Name the wall in every message',
      ) ?? {};
    const name = 'try/ladders';
    const there = { ref: LADDERS_THERE, name, remote: 'origin' };
    return {
      ...usual,
      refs: {
        ...usual.refs,
        branches: branches.map((one) =>
          one.name === name ? { ...one, ...more } : one,
        ),
        remoteBranches: [...remoteBranches, { ...there, commit, committedAt }],
      },
    };
  };
const LADDERS_THERE = 'refs/remotes/origin/try/ladders';
const TO_LADDERS = ['menu of origin/try/ladders', 'Switch…'];
const TO_MAIN = ['menu of origin/main', 'Switch…'];
/** The present branch and the one of its name on the remote have parted, and it follows that no more. */
const partedFromItsName = (now: number): MadeUpRepository => {
  const usual = following(
    'feature/doors',
    'Name the wall in every message',
  )(now);
  const branches = usual.refs.branches.map(({ upstream, ...one }) =>
    one.name === 'feature/doors' || upstream === undefined
      ? one
      : { ...one, upstream },
  );
  return { ...usual, refs: { ...usual.refs, branches } };
};

const HERE_ALREADY: readonly Scene[] = [
  graph(
    'a remote branch is here already',
    'You have this branch already. It follows “origin/main”',
    { presses: TO_MAIN },
  ),
  graph(
    'a remote branch is here already and a text is not saved',
    'Not saved in this repository',
    { presses: TO_MAIN, unsaved: ['src/measure/wall.ts'] },
  ),
  {
    ...graph('a switch and a pull were done', '', {
      presses: [...TO_MAIN, 'Switch'],
    }),
    expect: { anchor: 'graph-tools', text: 'Pull: check' },
  },
  graph(
    'a pull after a switch is asked about when both sides have commits',
    'Pull “origin/try/ladders” into “try/ladders”?',
    {
      repository: besideLadders({ upstream: { ref: LADDERS_THERE } }),
      presses: [...TO_LADDERS, 'Switch'],
    },
  ),
  graph(
    'a remote branch is here already and does not follow it',
    'It does not follow “origin/try/ladders”, so nothing is pulled',
    { repository: besideLadders(), presses: TO_LADDERS },
  ),
  graph(
    'a remote branch gets another name here',
    'You have “try/ladders” already',
    {
      repository: besideLadders(),
      presses: [...TO_LADDERS, 'Create a branch with another name'],
    },
  ),
  graph('the way that was taken is refused', 'It does not exist any more', {
    repository: besideLadders(),
    presses: [
      ...[
        ...TO_LADDERS,
        'Create a branch with another name',
        'Name',
        'type mine',
      ],
      ...['told branch -try/ladders', 'Use the branch you have'],
    ],
  }),
  graph(
    'a remote branch is in another worktree',
    'so it cannot be switched to here',
    {
      repository: besideLadders({ otherWorktree: '/work/plumb-ladders' }),
      presses: TO_LADDERS,
    },
  ),
  graph(
    'a remote branch has the name of the present one, which does not follow it',
    'You are on “feature/doors” already',
    {
      repository: partedFromItsName,
      presses: ['menu of origin/feature/doors', 'Switch…'],
    },
  ),
];

const REFUSED: readonly Scene[] = [
  noted('the graph changed before a press', 'press once more', {
    isStale: true,
    presses: ['menu of main', 'Switch'],
  }),
  graph('a step is stopped by force', 'abort it afterwards', {
    ending: 'runs-locally',
    presses: ['menu of main', 'Delete…', 'Delete', 'Stop…'],
  }),
  graph('another repository is chosen', 'fence', {
    others: ['bridge', 'fence'],
    presses: ['Repository'],
  }),
  graph('three commits are picked and moved', 'Squash 3 Commits…', {
    presses: [
      'Go to “feature/doors”',
      ...['key Shift+ArrowDown', 'key Shift+ArrowDown', 'key Shift+F10'],
    ],
  }),
];

/** A repository with changes, in the middle of an operation that waits for the user. */
const waiting = (
  operation: 'cherry-pick' | 'merge' | 'rebase',
  more: Partial<GraphChanges> = {},
) =>
  usualWith({
    changes: { changed: 2, untracked: 0, conflicted: 0, operation, ...more },
  });
const WAITING: readonly Scene[] = [
  graph('several picked commits wait', 'git cherry-pick --continue', {
    repository: waiting('cherry-pick', { isSeveral: true }),
  }),
  {
    // It could leave one of them out and say nothing.
    ...graph('several picked commits do not go on here', '', {
      repository: waiting('cherry-pick', { isSeveral: true }),
    }),
    expect: { anchor: 'graph', text: 'Continue…', isAbsent: true },
  },
  graph('a rebase is aborted', '2 files have uncommitted changes', {
    ...{ repository: waiting('rebase'), presses: ['Abort…'] },
  }),
  graph('a rebase goes on', 'Continue the rebase?', {
    ...{ repository: waiting('rebase'), presses: ['Continue…'] },
  }),
  noted('a rebase stopped once more', 'stopped before its end', {
    ...{ ending: 'paused', repository: waiting('rebase') },
    presses: ['Continue…', 'Continue'],
  }),
  graph('no repository was found because git failed', 'Repository unknown', {
    repository: usualWith({ unfound: 'this' }),
  }),
  graph('another repository may be missing', 'may be missing here', {
    repository: usualWith({ unfound: 'another' }),
  }),
];

const ENDED: readonly Scene[] = [
  graph('a stash left conflicts', '1 file is in conflict', {
    repository: usualWith({
      changes: { changed: 2, untracked: 0, conflicted: 1 },
    }),
  }),
  graph('a merge stopped at conflicts', 'The merge waits: 2 files', {
    repository: usualWith({
      changes: { changed: 4, untracked: 0, conflicted: 2, operation: 'merge' },
    }),
  }),
  graph('a rebase waits', 'Continue…', {
    repository: usualWith({
      changes: { changed: 2, untracked: 0, conflicted: 0, operation: 'rebase' },
    }),
  }),
  {
    ...graph('a pull from the bar runs at once', '', {
      ...{ ending: 'runs', presses: ['Pull'] },
    }),
    expect: { anchor: 'graph-tools', text: 'Pull: loading' },
  },
  graph('a push is asked about when the branch is new there', 'is new there', {
    ...{ repository: following('feature/doors'), presses: PUSH },
  }),
  graph(
    'a push is asked about when it goes to a branch of another name',
    'to “origin/main”?',
    { repository: following('main', PUSHED), presses: PUSH },
  ),
  graph(
    'a push is asked about when the remote has other commits',
    'that this branch lacks',
    {
      repository: following('feature/doors', 'Name the wall in every message'),
      presses: PUSH,
    },
  ),
  graph(
    'a pull is asked about when both sides have commits',
    'Put yours on top',
    {
      repository: following('feature/doors', 'Name the wall in every message'),
      presses: ['Pull'],
    },
  ),
  graph('a push of the menu is always asked about', 'Push “feature/doors”', {
    presses: ['menu of feature/doors', 'Push…'],
  }),
  graph('a push runs and can be cancelled', 'Cancel', {
    ending: 'runs',
    presses: PUSH,
  }),
  {
    ...graph('the icon of a push turns', '', { ending: 'runs', presses: PUSH }),
    expect: { anchor: 'graph-tools', text: 'Push 2 commits: loading' },
  },
  {
    ...graph('an icon turns on while another run of its kind is refused', '', {
      ending: 'runs',
      presses: ['Fetch from all remotes', 'told other run'],
    }),
    expect: { anchor: 'graph-tools', text: 'Fetch from all remotes: loading' },
  },
  {
    ...graph('a fetch was done', '', { presses: ['Fetch from all remotes'] }),
    expect: { anchor: 'graph-tools', text: 'Fetch from all remotes: check' },
  },
  {
    ...graph('the icon of Refresh turns', '', {
      ...{ isSlow: true, presses: ['Refresh'] },
    }),
    expect: { anchor: 'graph-tools', text: 'Refresh: refresh turns' },
  },
  {
    ...graph('all was read again', '', {
      ...{ isSlow: true, presses: ['Refresh', 'told answer'] },
    }),
    expect: { anchor: 'graph-tools', text: 'Refresh: check' },
  },
  graph('a local step runs', 'Delete', {
    ending: 'runs-locally',
    presses: ['menu of main', 'Delete…', 'Delete'],
  }),
  noted('a push needs a terminal', 'Open Terminal', {
    ending: 'needs-input',
    presses: PUSH,
  }),
  noted('a switch was done but its hook failed', 'ended with an error', {
    ending: 'hook-failed',
    presses: ['menu of main', 'Switch'],
  }),
  noted('a push failed', 'The branch is protected', {
    ending: 'failed',
    presses: PUSH,
  }),
  said('the remote had lost a branch', 'on the remote already', {
    ending: 'gone-on-remote',
    presses: DELETE_THERE,
  }),
  noted('a branch changed on the remote', 'Fetch first', {
    ending: 'moved-on-remote',
    presses: DELETE_THERE,
  }),
  noted(
    'a pull finds that the remote has the branch no more',
    'is no longer on “origin”, so there is nothing to pull',
    { ...LOST, presses: ['Pull 1 commit'] },
  ),
  {
    ...graph('nothing is there to pull from a branch that is gone', '', {
      ...{ ...LOST, presses: ['Fetch from all remotes'] },
    }),
    expect: {
      anchor: 'graph-names',
      text: 'button "Pull: “origin/feature/doors” is no longer on the remote"',
    },
  },
  said('the name of a branch that is gone was removed', 'Removed “origin/', {
    ...LOST,
    presses: [
      'Pull 1 commit',
      'beside the note Remove origin/feature/doors Here',
    ],
  }),
  noted('a stop by force left a lock', 'Left: “/work/bridge/.git/index.lock”', {
    ending: 'locked',
    presses: ['menu of main', 'Merge into “feature/doors”…', 'Merge'],
  }),
  noted('a push was cancelled', 'may have arrived', {
    ending: 'cancelled',
    presses: PUSH,
  }),
  graph(
    'text in an editor is not saved',
    'Not saved in this repository, so git does not see it',
    {
      unsaved: ['src/measure/wall.ts'],
      presses: ['menu of main', 'Switch'],
    },
  ),
  noted('a merge stopped after a press', 'In conflict: “src/measure/wall.ts”', {
    ending: 'stopped',
    presses: ['menu of main', 'Merge into “feature/doors”…', 'Merge'],
  }),
  noted('changes of the user are in a stash', 'are in a stash', {
    ending: 'stash-left',
    presses: ['menu of main', 'Switch'],
  }),
];

/** The graph over made-up repositories, and over a real one where it was collected. */
export const GRAPH_SCENES: readonly Scene[] = [
  ...REPOSITORIES,
  ...REAL,
  ...STATES,
  ...MENU_PULLS,
  ...PICKED,
  ...ARRANGED,
  ...PICKS,
  ...SOUGHT,
  ...BY_KEYS,
  ...READ_AGAIN,
  ...COLORED,
  ...RESTING,
  ...CHOOSING_BRANCHES,
  ...CONFIRMED,
  ...NAMED,
  ...HERE_ALREADY,
  ...REFUSED,
  ...WAITING,
  ...ENDED,
];
