import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import type { World } from '../world/world';
import { withLean } from './rows';
import type { Scene } from './scene';

const file = (
  path: string,
  additions: number | undefined,
  deletions: number | undefined,
  more: Partial<CommitFile> = {},
): CommitFile => ({
  ...{ status: 'modified', path, additions, deletions },
  ...{ oldMode: '100644', newMode: '100644' },
  ...{ oldId: 'b0'.repeat(20), newId: 'b1'.repeat(20) },
  ...more,
});
const FILES = [
  file('docs/guide.md', 12, 0, { status: 'added' }),
  file('docs/pictures/wall.png', undefined, undefined),
  file('src/plumb.ts', 1, 1),
  file('src/walls/lean/angle.ts', 4, 2, {
    status: 'renamed',
    oldPath: 'src/angle.ts',
  }),
  file('src/walls/lean/old.ts', 0, 48, { status: 'deleted' }),
  file('vendor/level', 1, 1, { oldMode: '160000', newMode: '160000' }),
  file('README.md', 3, 1),
];

/** The same in a partial clone that has not fetched the contents. */
const UNCOUNTED = FILES.map((one): CommitFile => ({
  ...one,
  ...{ additions: undefined, deletions: undefined, isUncounted: true },
}));

const scene = (
  title: string,
  text: string,
  files: World['files'] = { files: FILES },
  more: Partial<Scene> = {},
): Scene => ({
  title: `Changed Files: ${title}`,
  world: { rows: withLean({ of: 'lean' }), files },
  pose: 'changed-files',
  expect: { anchor: 'side-bar', text },
  ...more,
});

/** The files of the commit in `Commit Details`, and what their rows open. */
export const CHANGED_FILES_SCENES: readonly Scene[] = [
  scene('every kind of change', 'walls/lean'),
  scene('at the end of a shallow clone', 'plumb.ts', {
    files: FILES.slice(2, 3),
    parentIsMissing: true,
  }),
  scene(
    'the lines are not counted',
    '',
    { files: UNCOUNTED },
    {
      expect: { anchor: 'side-bar', text: 'binary', isAbsent: true },
    },
  ),
  scene('more than are listed', 'plumb.ts', {
    files: FILES.slice(2, 3),
    total: 1234,
  }),
  scene(
    'press a file',
    '',
    { files: FILES.slice(2, 3) },
    {
      press: 'plumb.ts',
      expect: { anchor: 'document', text: 'wall.bottom - wall.top' },
    },
  ),
  scene('press View as List', 'src/walls/lean · +4 −2', undefined, {
    press: 'View as List',
  }),
  scene('press View as Tree', 'walls/lean', undefined, {
    settings: { 'plumbline.files.viewMode': 'list' },
    press: 'View as Tree',
  }),
  scene('press Open Commit at the head', '', undefined, {
    press: 'Open Commit',
    expect: { anchor: 'changes', text: 'b2b2b2b Measure the lean from' },
  }),
];
