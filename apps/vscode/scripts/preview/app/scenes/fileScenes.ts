import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import type { CodeLensForm } from '#vscode/features/code-lens/constants/codeLens';
import { OWN_EMAIL } from '../world/cast';
import type { Row } from '../world/world';
import { USUAL, withLean } from './rows';
import type { Scene } from './scene';

/** Both functions of the file changed by several people. */
const MIXED: readonly Row[] = [
  { of: 'wall', lines: 9 },
  { of: 'lean', lines: 2 },
  { of: 'plumb', lines: 5 },
  { of: 'lean' },
];

/** One scene for each form; a new form without one does not compile. */
const FORMS: Readonly<Record<CodeLensForm, Scene>> = {
  recentChangeAndAuthors: {
    title: 'Code lens: the latest author among several',
    world: {
      rows: MIXED,
      codeLens: { enabled: true, form: 'recentChangeAndAuthors' },
    },
    expect: {
      anchor: 'code-lens',
      text: 'Ann Example and 2 others',
    },
  },
  recentChange: {
    title: 'Code lens: the latest change only',
    world: { rows: MIXED, codeLens: { enabled: true, form: 'recentChange' } },
    // Nobody stands between the times.
    expect: { anchor: 'code-lens', text: '6 months ago\n3 days ago' },
  },
};

const FOUND = {
  ...GRADE_TRACES.unconfirmed,
  url: undefined,
  circumstance: 'unreachable',
} as const;
/** What a lens is called, what is known of the pull request, and its text with its tooltip. */
const LENS_TIPS = [
  ['the time', GRADE_TRACES.confirmed, '3 days ago = Open Commit b2b2b2b'],
  ['the author', GRADE_TRACES.confirmed, 'Ann Example = Show Function History'],
  [
    'a pull request',
    GRADE_TRACES.confirmed,
    'PR #12 = Open PR #12 · Confirmed',
  ],
  [
    'a pull request without a page',
    FOUND,
    'PR #12 = Look Up Pull Request · Unconfirmed',
  ],
] as const;

const kind = (path: string, more: Partial<CommitFile>): CommitFile => ({
  status: 'modified',
  path,
  oldMode: '100644',
  newMode: '100644',
  oldId: '',
  newId: '',
  ...more,
});
/** One file for each kind of change, and one that is no text. */
const KINDS: readonly CommitFile[] = [
  kind('src/plumb.ts', {}),
  kind('docs/guide.md', { status: 'added' }),
  kind('docs/old/manual.md', { status: 'deleted' }),
  kind('src/walls/lean.ts', { status: 'renamed', oldPath: 'src/lean.ts' }),
  kind('media/wall.png', {
    oldId: '5f1c3b7'.padEnd(40, '0'),
    newId: 'c0ffee1'.padEnd(40, '0'),
  }),
];

/** More than are opened at once, with the file of the cursor behind the first thousand. */
const MANY = [
  ...Array.from({ length: 1233 }, (_, at) =>
    kind(`src/parts/part${at}.ts`, {}),
  ),
  kind('src/plumb.ts', {}),
];

/** What is shown of a whole file: code lenses, and what the actions open. */
export const FILE_SCENES: readonly Scene[] = [
  ...Object.values(FORMS),
  {
    title: 'Code lens: one author',
    world: { rows: USUAL },
    expect: { anchor: 'code-lens', text: 'Ann Example' },
  },
  {
    title: 'Code lens: you among the authors',
    world: { rows: USUAL, userEmail: OWN_EMAIL },
    expect: { anchor: 'code-lens', text: 'Cho Placeholder (You)' },
  },
  {
    title: 'Code lens: a function of new lines only',
    world: { rows: withLean({ of: 'uncommitted' }) },
    expect: { anchor: 'code-lens', text: 'Not committed yet' },
  },
  {
    title: 'Code lens: with a pull request',
    world: { rows: USUAL, pull: GRADE_TRACES.confirmed },
    expect: {
      anchor: 'code-lens',
      text: 'Ann Example\n | \n3 days ago\n | \n PR #12',
    },
  },
  ...LENS_TIPS.map(([name, pull, text]) => ({
    title: `Code lens: what ${name} says it does`,
    world: { rows: USUAL, pull },
    expect: { anchor: 'code-lens-tips' as const, text },
  })),
  {
    title: 'Code lens: press the time',
    world: { rows: USUAL, pull: GRADE_TRACES.confirmed },
    press: '3 days ago',
    expect: { anchor: 'changes', text: 'b2b2b2b Measure the lean from' },
  },
  {
    title: 'Code lens: press a pull request without a page',
    world: { rows: USUAL, pull: FOUND },
    press: 'PR #12',
    expect: { anchor: 'message', text: 'Not connected in the preview' },
  },
  {
    title: 'Code lens: press the pull request',
    world: { rows: USUAL, pull: GRADE_TRACES.confirmed },
    press: 'PR #12',
    expect: { anchor: 'browser', text: 'https://github.com/o/r/pull/12' },
  },
  {
    title: 'Code lens: turned off',
    world: {
      rows: USUAL,
      codeLens: { enabled: false, form: 'recentChangeAndAuthors' },
    },
    expect: { anchor: 'code-lens', text: '', isAbsent: true },
  },
  {
    title: 'File History: its commits',
    world: { rows: USUAL },
    pose: 'file-history',
    expect: { anchor: 'list', text: 'Ann Example, 3 days ago' },
  },
  {
    title: 'File History: cut at 200 commits',
    world: { rows: USUAL, history: 201 },
    pose: 'file-history',
    expect: { anchor: 'list', text: 'Change 201 of the file' },
  },
  {
    title: 'Open Commit',
    world: { rows: USUAL },
    pose: 'open-commit',
    expect: { anchor: 'changes', text: 'b2b2b2b Measure the lean from' },
  },
  {
    title: 'Open Commit: every kind of change',
    world: { rows: withLean({ of: 'explained' }), files: { files: KINDS } },
    pose: 'open-commit',
    expect: { anchor: 'changes', text: '20,112 bytes (c0ffee1).' },
  },
  {
    title: 'Open Commit: more files than are opened',
    world: { rows: withLean({ of: 'twoLines' }), files: { files: MANY } },
    pose: 'open-commit',
    expect: {
      anchor: 'message',
      text: 'changed 1,234 files; 1,000 of them are open.',
    },
  },
  {
    title: 'Open Commit: the files before those that are open',
    world: { rows: withLean({ of: 'twoLines' }), files: { files: MANY } },
    pose: 'open-commit',
    press: 'editor button: Open Previous 1,000 Files',
    // It was left out before.
    expect: { anchor: 'changes', text: 'part0.ts' },
  },
  {
    title: 'Open Commit: the title says which files are open',
    world: { rows: withLean({ of: 'twoLines' }), files: { files: MANY } },
    pose: 'open-commit',
    expect: {
      anchor: 'changes',
      text: 'a9a9a9a · 235–1,234 of 1,234 · Measure',
    },
  },
  {
    title: 'Open Commit: the oldest commit of a shallow clone',
    world: {
      rows: withLean({ of: 'paragraphs' }),
      files: { parent: undefined, parentIsMissing: true },
    },
    pose: 'open-commit',
    expect: { anchor: 'message', text: 'no history before this commit' },
  },
  {
    title: 'Open Commit: a line that is not committed',
    world: { rows: withLean({ of: 'uncommitted' }) },
    pose: 'open-commit',
    expect: { anchor: 'message', text: 'This line is not committed yet.' },
  },
  {
    title: 'Open Commit: side by side however narrow, by a setting of VS Code',
    world: { rows: withLean({ of: 'unnumbered' }), files: { files: KINDS } },
    pose: 'open-commit',
    settings: { 'diffEditor.useInlineViewWhenSpaceIsLimited': false },
    expect: { anchor: 'changes', text: 'guide.md' },
  },
  {
    title: 'Open Commit: nothing to compare',
    world: { rows: withLean({ of: 'marks' }), files: { files: [], total: 0 } },
    pose: 'open-commit',
    expect: { anchor: 'document', text: 'Author: Bo Sample' },
  },
  {
    title: 'Open Commit as Patch',
    world: { rows: USUAL },
    pose: 'open-commit-patch',
    expect: { anchor: 'document', text: 'Author: Ann Example' },
  },
  {
    title: 'Open Commit as Patch: cut at 2 MiB',
    // VS Code keeps an opened document for a while, so this is another commit than above.
    world: { rows: withLean({ of: 'long' }), isCommitCut: true },
    pose: 'open-commit-patch',
    expect: {
      anchor: 'document',
      text: 'The rest of this commit is not shown',
    },
  },
  {
    title: 'Copy Commit ID',
    world: { rows: USUAL },
    pose: 'copy-commit-id',
    expect: { anchor: 'status-bar', text: 'Copied the commit ID b2b2b2b' },
  },
  {
    title: 'Copy Commit ID: a line that is not committed',
    world: { rows: withLean({ of: 'uncommitted' }) },
    pose: 'copy-commit-id',
    expect: { anchor: 'message', text: 'This line is not committed yet.' },
  },
  {
    title: 'Open Commit on GitHub: no repository there',
    world: { rows: USUAL },
    pose: 'commit-on-github',
    expect: {
      anchor: 'message',
      text: 'No GitHub repository is known for this line.',
    },
  },
  {
    title: 'Open File at This Commit',
    world: { rows: USUAL },
    pose: 'file-at-commit',
    expect: { anchor: 'document', text: 'export function leanOf' },
  },
  {
    title: 'Compare with Previous Change',
    world: { rows: USUAL },
    pose: 'previous-change',
    expect: { anchor: 'document', text: 'wall.bottom - wall.top' },
  },
  {
    title: 'Compare with Previous Change: nothing before',
    world: {
      rows: withLean({ of: 'lean', more: { previousCommit: undefined } }),
    },
    pose: 'previous-change',
    expect: {
      anchor: 'document',
      text: 'wall.bottom - wall.top',
      isAbsent: true,
    },
  },
  {
    title: 'Message: the repository was optimized',
    world: { rows: USUAL },
    pose: 'optimize',
    expect: { anchor: 'message', text: 'Repository optimized' },
  },
  {
    title: 'Message: git is too old to optimize',
    world: {
      rows: USUAL,
      git: { kind: 'version-unsupported', version: 'git version 2.40.0' },
    },
    pose: 'optimize',
    expect: { anchor: 'message', text: 'git version 2.40.0 is installed.' },
  },
];
