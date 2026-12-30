import { SHOWN_SAMPLE, SAMPLE_PICTURE } from '../world/pictures';
import type { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import type { World } from '../world/world';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { USUAL, withLean } from './rows';
import type { Pose, Scene } from './scene';

const DEFERRED: World = {
  rows: USUAL,
  failure: { kind: 'deferred-partial-clone' },
};

/** What makes each status, and what a screen reader is told of it; a new status without one does not compile. */
const STATUSES: Readonly<
  Record<
    keyof typeof PRESENTATION.status,
    { readonly world: World; readonly pose?: Pose; readonly text: string }
  >
> = {
  ownership: {
    world: { rows: USUAL, failure: { kind: 'dubious-ownership' } },
    text: 'Repository ownership mismatch',
  },
  deferred: { world: DEFERRED, text: 'Blame deferred' },
  gitMissing: {
    world: { rows: USUAL, git: { kind: 'git-missing' } },
    text: 'Git not found',
  },
  gitOld: {
    world: {
      rows: USUAL,
      git: { kind: 'version-unsupported', version: 'git version 2.40.0' },
    },
    text: 'Git 2.50.0 or later required',
  },
  failed: {
    world: { rows: USUAL, failure: { kind: 'killed', signal: 'SIGKILL' } },
    text: 'Blame failed',
  },
  fetching: {
    world: { ...DEFERRED, fetch: 'never-ends' },
    pose: 'fetch',
    text: 'Fetching blame data',
  },
  fetchFailed: {
    world: { ...DEFERRED, fetch: 'fails' },
    pose: 'fetch',
    text: 'Blame fetch failed',
  },
  ignoreRevs: {
    world: { rows: USUAL, ignoreFile: 'applied' },
    text: 'Ignoring revisions',
  },
  loading: { world: { rows: USUAL, arrives: 'never' }, text: 'Loading blame' },
  ignoreFileInvalid: {
    world: { rows: USUAL, ignoreFile: 'invalid' },
    text: 'Ignore file invalid',
  },
};

/** The item of the status bar in every state. */
export const STATUS_SCENES: readonly Scene[] = [
  ...Object.values(STATUSES).map(({ text, ...state }) => ({
    ...state,
    title: `Status bar: ${text}`,
    expect: { anchor: 'status-names' as const, text },
  })),
  ...Object.entries({
    'a line': [{ rows: USUAL }, 'codicon-git-commit 16, first on the right:'],
    'a long wait': [
      STATUSES.loading.world,
      'codicon-loading 16, first on the right: Plumbline',
    ],
    'a warning': [
      DEFERRED,
      'codicon-warning 16, first on the right: Plumbline',
    ],
  } as const).map(([name, [world, text]]) => ({
    ...{ world, title: `Status bar: the look of ${name}` },
    expect: { anchor: 'status-look' as const, text },
  })),
  {
    title: 'Status bar: the pull request that brought the line',
    world: { rows: USUAL, pull: GRADE_TRACES.confirmed },
    expect: { anchor: 'status-names', text: 'days ago, PR #' },
  },
  {
    title: 'Status bar: the end of a shallow clone, without a pull request',
    world: {
      rows: withLean({ of: 'lean' }),
      cloneEnd: 'lean',
      pull: GRADE_TRACES.confirmed,
    },
    expect: { anchor: 'status-bar', text: '#12', isAbsent: true },
  },
  {
    title: 'Status bar: the picture of the author in the card',
    world: { rows: USUAL, picture: SAMPLE_PICTURE },
    press: 'item card',
    expect: { anchor: 'picture', text: SHOWN_SAMPLE },
  },
  {
    title: 'Status bar: the card of the line, and its links',
    world: { rows: USUAL, pull: GRADE_TRACES.confirmed },
    press: 'item card: Copy Commit ID',
    expect: { anchor: 'status-bar', text: 'Copied the commit ID' },
  },
  {
    title: 'Plumbline list: the branch graph',
    world: { rows: USUAL },
    press: 'menu: Branch Graph',
    expect: { anchor: 'graph', text: 'Test doors that stand open' },
  },
  {
    title: 'Status bar: what a deferred blame needs',
    world: DEFERRED,
    press: 'menu: ',
    expect: { anchor: 'list', text: 'Fetch and blame this file' },
  },
];
