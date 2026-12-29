import { describe, expect, it } from 'vitest';
import { findFaults, findNotes } from '../lib/findFaults.mjs';

const REAL = {
  message: 'Fix the wall (#7)\n\nIt leaned.',
  trace: {
    grade: 'confirmed',
    number: 7,
    pulls: [{ number: 7, title: 'Fix the wall' }],
  },
};
const HOVER =
  'Ann 1 year ago\n\nFix the wall (#7)\n\nIt leaned.\n\nFix the wall#7 merged';
const faultsOf = (hover: string, more = {}) =>
  findFaults(REAL, { hover, lineEnd: 'Ann', untidy: [], ...more });

describe('the faults of a hover', () => {
  it('are none in a good one, and none for what the message itself says', () => {
    expect(faultsOf(HOVER)).toEqual([]);
    const message = 'Fix $(zap) &amp; undefined (#7)\n\nsame words\nsame words';
    const drawn = { hover: message, lineEnd: 'Ann', untidy: [] };
    expect(findFaults({ ...REAL, message }, drawn)).toEqual([]);
  });

  it.each([
    ['no hover', '', 'there is no hover'],
    [
      'a denied pull request',
      `${HOVER}\nNo pull request`,
      'it says "No pull request" beside #7',
    ],
    ['an unnamed pull request', 'Ann\n\nFix the wall', 'it does not name #7'],
    [
      'a line twice',
      `${HOVER}\nAnn 1 year ago`,
      'it says "Ann 1 year ago" 2 times',
    ],
    ['empty rows', HOVER.replace('\n\n', '\n\n\n'), 'it has an empty row'],
    [
      'an icon left as text',
      `${HOVER} $(git-merge)`,
      'it shows "$(git-merge)"',
    ],
    ['a missing value', `${HOVER} undefined`, 'it shows "undefined"'],
  ])('tell of %s', (_, hover, fault) => {
    expect(faultsOf(hover)).toEqual([fault]);
  });

  it('tell of a missing text at the line end and of what is untidy', () => {
    expect(faultsOf(HOVER, { lineEnd: '', untidy: ['it scrolls'] })).toEqual([
      'it scrolls',
      'there is no text at the end of the line',
    ]);
  });
});

it('notes the title of the pull request in that of the commit, and a cut text', () => {
  const twice = 'the pull request has the title of the commit';
  const cut = 'the text at the line end goes past the window';
  expect(findNotes(REAL, true)).toEqual([twice, cut]);
  expect(findNotes({ ...REAL, message: 'Fix a wall (#7)' }, false)).toEqual([]);
  expect(findNotes({ message: 'Fix', trace: undefined }, false)).toEqual([]);
});
