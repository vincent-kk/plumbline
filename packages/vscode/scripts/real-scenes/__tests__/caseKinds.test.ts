import { describe, expect, it } from 'vitest';
import { LOGGED_KINDS, spread, type LoggedCommit } from '../collect/caseKinds';

const PLAIN: LoggedCommit = {
  ...{ commit: 'a', parents: ['b'], authorTime: 100, commitTime: 100 },
  ...{ subject: 'Work', body: 'Why it is so.' },
};
const kindsOf = (more: Partial<LoggedCommit>) =>
  Object.entries(LOGGED_KINDS)
    .filter(([, is]) => is({ ...PLAIN, ...more }))
    .map(([kind]) => kind);

describe('the kinds of a commit', () => {
  it.each<[string, Partial<LoggedCommit>, string[]]>([
    ['nothing special', {}, ['no number']],
    ['a number', { subject: 'Fix (#7)' }, ['number in title']],
    [
      'a number and a later commit time',
      { subject: 'Fix (#7)', commitTime: 161 },
      ['rewritten', 'number in title'],
    ],
    ['a merge', { parents: ['b', 'c'] }, ['merge']],
    ['a revert', { subject: 'Revert "x"' }, ['revert', 'no number']],
    [
      'a long message',
      { body: 'x'.repeat(1500) },
      ['long message', 'no number'],
    ],
    ['only a title', { body: '\n' }, ['title only', 'no number']],
    ['a Korean title', { subject: '고침' }, ['Korean title', 'no number']],
    [
      'two numbers',
      { subject: 'Fix (#7)', body: 'Follows #6, not a/b#5 or &#39;' },
      ['several numbers', 'number in title'],
    ],
  ])('are told of %s', (_, more, kinds) => {
    expect(kindsOf(more)).toEqual(kinds);
  });
});

it('takes few entries from the whole list, each once', () => {
  const list = Array.from({ length: 100 }, (_, at) => at);
  expect(spread(list).slice(0, 3)).toEqual([50, 25, 75]);
  expect(spread(list).toSorted((a, b) => a - b)).toEqual(list);
  expect(spread([])).toEqual([]);
});
