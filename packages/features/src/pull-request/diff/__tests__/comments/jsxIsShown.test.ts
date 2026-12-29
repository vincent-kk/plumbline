// filid:contract AC-pr-diff-jsx-is-shown
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { comparisonOf } from '../helpers/comparisonOf';

const judge = (name: string, base: string, head: string) =>
  judgeChanges(comparisonOf(name, base, head));

const NONE = { kind: 'judged', changes: [], isCommentsOnly: false };

describe('a change in the text of JSX that looks like one of comments', () => {
  it.each([
    ['its text', '<p>\n  // old\n</p>', '<p>\n  // new\n</p>'],
    ['an empty line in it', '<p>\n  a\n</p>', '<p>\n\n  a\n</p>'],
    ['a comment in braces', '<p>\n  {/* a */}\n</p>', '<p>\n  {/* b */}\n</p>'],
  ])('is none of these in JSX: %s', (_, base, head) => {
    const [before, after] = [`x = (${base});`, `x = (${head});`];
    expect(judge('a.tsx', before, after)).toEqual(NONE);
    expect(judge('a.jsx', before, after)).toEqual(NONE);
  });
});
