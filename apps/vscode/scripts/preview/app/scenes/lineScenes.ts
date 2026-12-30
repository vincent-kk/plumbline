import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { OWN_EMAIL } from '../world/cast';
import { LINE_END_LOOK } from './lineEndLook';
import { USUAL, withLean } from './rows';
import type { Scene } from './scene';

/** The text at the end of the cursor line, and the hover there. */
export const LINE_SCENES: readonly Scene[] = [
  {
    title: 'Line end: another author',
    world: { rows: USUAL },
    expect: {
      anchor: 'line-end',
      text: 'Ann Example, 3 days ago · Measure the lean from the bottom',
    },
  },
  {
    title: 'Line end: it steps back and stands upright',
    world: { rows: USUAL },
    expect: {
      anchor: 'line-end-look',
      text: LINE_END_LOOK,
    },
  },
  {
    title: 'Line end: upright after a slanted comment',
    world: { rows: USUAL },
    line: 8,
    settings: {
      'editor.tokenColorCustomizations': { comments: { fontStyle: 'italic' } },
    },
    expect: {
      anchor: 'line-end-look',
      text: LINE_END_LOOK,
    },
  },
  {
    title: 'Line end: your own commit',
    world: { rows: USUAL, userEmail: OWN_EMAIL },
    line: 16,
    expect: {
      anchor: 'line-end',
      text: 'You, 20 days ago · Tell whether a wall stands true',
    },
  },
  {
    title: 'Line end: not committed',
    world: { rows: withLean({ of: 'uncommitted' }) },
    expect: {
      anchor: 'line-end',
      text: 'You, 10 minutes ago · Not committed yet',
    },
  },
  {
    title: 'Line end: a new file',
    world: { rows: USUAL, isUntracked: true },
    expect: {
      anchor: 'line-end',
      text: 'You, 10 minutes ago · Not committed yet',
    },
  },
  {
    title: 'Line end: a long summary is cut',
    world: { rows: withLean({ of: 'long' }) },
    expect: {
      anchor: 'line-end',
      text: 'Ann Example, 5 days ago · Measure the lean from the bottom of the wall and …',
    },
  },
  {
    title: 'Line end: a long Korean summary is cut at the same width',
    world: { rows: withLean({ of: 'longKorean' }) },
    expect: {
      anchor: 'line-end',
      text: '아래쪽부터 재고, 설명서의 그림도 같…',
    },
  },
  {
    title: 'Line end: a slow blame has not reached the line',
    world: { rows: USUAL, arrives: 'first-row-only' },
    expect: { anchor: 'line-end', text: '', isAbsent: true },
  },
  {
    title: 'Hover: a commit',
    world: { rows: USUAL },
    pose: 'hover',
    expect: {
      anchor: 'hover',
      text: '3 days ago (Dec 19, 2026)',
    },
  },
  {
    title: 'Hover: not committed',
    world: { rows: withLean({ of: 'uncommitted' }) },
    pose: 'hover',
    expect: { anchor: 'hover', text: 'Cho Placeholder (You)' },
  },
  {
    title: 'Hover: a new file',
    world: { rows: USUAL, isUntracked: true },
    pose: 'hover',
    expect: { anchor: 'hover-names', text: 'File History', isAbsent: true },
  },
  {
    title: 'Hover: moved by an ignored revision',
    world: {
      rows: withLean({ of: 'lean', more: { ignored: true } }),
      ignoreFile: 'applied',
    },
    pose: 'hover',
    expect: { anchor: 'hover-tips', text: 'Blame skipped a newer change' },
  },
  {
    title: 'Hover: the oldest commit that is here, without a previous change',
    world: {
      rows: withLean({
        of: 'lean',
        more: { previousCommit: undefined, boundary: true },
      }),
    },
    pose: 'hover',
    expect: { anchor: 'hover-names', text: 'Previous Change', isAbsent: true },
  },
  {
    title: 'Hover: the end of a shallow clone, whose line can be older',
    world: {
      rows: withLean({
        of: 'lean',
        more: { previousCommit: undefined, boundary: true },
      }),
      cloneEnd: 'lean',
      pull: GRADE_TRACES.unconfirmed,
    },
    pose: 'hover',
    expect: {
      anchor: 'hover',
      text: 'This clone ends at this commit, so the line can be older',
      isTidy: true,
    },
  },
  {
    title: 'Hover: a revert',
    world: { rows: withLean({ of: 'revert' }) },
    pose: 'hover',
    expect: { anchor: 'hover', text: 'This reverts commit b2b2b2b' },
  },
  {
    title: 'Hover: a summary with Markdown and icons stays text',
    world: { rows: withLean({ of: 'marks' }) },
    pose: 'hover',
    expect: {
      anchor: 'hover',
      text: 'Fix `$(zap)`, *stars*, <b>tags</b> and [links](https://example.invalid)',
    },
  },
];
