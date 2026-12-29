import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { CAST, NOW, OWN_EMAIL } from '../world/cast';
import type { World } from '../world/world';
import { USUAL, withLean } from './rows';
import type { Scene } from './scene';

const { confirmed } = GRADE_TRACES;
const url = `${confirmed.repositoryUrl}/pull/12`;
const MERGED: PullTrace = {
  ...confirmed,
  pulls: [
    {
      ...{ number: 12, url, title: 'Measure walls from the bottom up' },
      ...{ state: 'merged', at: NOW - 2 * 86_400 },
    },
  ],
};
const PLACE = { path: 'src/plumb.ts', line: 10 };

const scene = (
  title: string,
  text: string,
  world: Partial<World> = {},
  more: Partial<Scene> = {},
): Scene => ({
  title: `Histories: ${title}`,
  world: { rows: USUAL, pull: MERGED, ...world },
  pose: 'side-bar',
  expect: { anchor: 'side-bar', text },
  ...more,
});

const OLDEST = 'Describe a wall by three measures';
const FETCH_REST = 'Fetch to look for earlier history';

/** A history that a partial clone knows in part, after a press on its last row. */
const restScene = (
  title: string,
  world: Partial<World>,
  anchor: Scene['expect']['anchor'],
  text: string,
) =>
  scene(
    title,
    text,
    { isHistoryPartial: true, ...world },
    { press: FETCH_REST, expect: { anchor, text } },
  );

/** `File History` and `Line History`, and what their rows open. */
export const HISTORY_SCENES: readonly Scene[] = [
  scene('merged pull requests', '#12 Tell whether a wall stands true'),
  // The side bar is as wide as VS Code makes it, which is narrow.
  scene(
    'the age comes before the title',
    '3d Measure the lean from the bottomAnn Example',
    {
      pull: CIRCUMSTANCE_TRACES['not-on-remote'],
    },
  ),
  scene(
    'your own commits have their name alone',
    'Cho Placeholder (You)',
    { rows: withLean({ of: 'plumb' }), userEmail: OWN_EMAIL },
    {
      expect: {
        ...{ anchor: 'side-bar', text: 'Cho Placeholder (You)' },
        isAbsent: true,
      },
    },
  ),
  scene('no pull request is known', 'Describe a wall by three measures', {
    pull: CIRCUMSTANCE_TRACES['not-on-remote'],
  }),
  scene(
    'automatic lookups are off',
    'Pull request not looked up',
    {
      pull: CIRCUMSTANCE_TRACES['not-looked-up'],
    },
    {
      expect: { anchor: 'commit-details', text: 'Pull request not looked up' },
    },
  ),
  scene('a line with one change', '#12 Measure the lean', {
    lineHistory: { entries: [{ ...CAST.lean, ...PLACE }], truncated: false },
  }),
  scene('the end of a shallow clone', 'The earlier history is not in', {
    lineHistory: {
      entries: [{ ...CAST.lean, ...PLACE, parentIsMissing: true }],
      truncated: false,
    },
  }),
  scene('a fetch may tell more', FETCH_REST, { isHistoryPartial: true }),
  restScene('the rest is fetched', {}, 'side-bar', OLDEST),
  restScene(
    'the rest is being fetched',
    { fetch: 'never-ends' },
    'side-bar-icons',
    'sync modifier-spin',
  ),
  restScene(
    'the rest could not be fetched',
    { fetch: 'fails' },
    'side-bar',
    'Fetch failed. Try again',
  ),
  scene(
    'press a row',
    '',
    {},
    {
      press: '#12 Tell whether a wall',
      expect: { anchor: 'document', text: 'wall.bottom - wall.top' },
    },
  ),
  scene(
    'press a row, and Commit Details tells of it',
    'Cho Placeholder',
    {},
    {
      press: '#12 Tell whether a wall',
      expect: { anchor: 'commit-details', text: 'Cho Placeholder' },
    },
  ),
];

const functionScene = (
  title: string,
  expect: Scene['expect'],
  world: Partial<World> = {},
  more: Partial<Scene> = {},
): Scene => ({
  title: `Function history: ${title}`,
  world: { rows: USUAL, pull: MERGED, ...world },
  press: 'Ann Example',
  expect,
  ...more,
});

/** What a press on the authors above a function opens, from a side bar that is closed. */
export const FUNCTION_SCENES: readonly Scene[] = [
  functionScene('its commits', { anchor: 'side-bar', text: OLDEST }),
  functionScene('its name beside the title', {
    anchor: 'side-bar-heads',
    text: 'leanOf',
  }),
  functionScene('the focus stays in the editor', {
    anchor: 'side-bar-heads',
    text: 'focus in workbench.parts.editor',
  }),
  functionScene(
    'it is not committed',
    { anchor: 'side-bar-notes', text: 'This function is not committed yet.' },
    { isNew: true },
  ),
  functionScene(
    'the cursor goes to another function',
    { anchor: 'side-bar-heads', text: 'leanOf', isAbsent: true },
    {},
    { thenClick: 'return Math.abs' },
  ),
];
