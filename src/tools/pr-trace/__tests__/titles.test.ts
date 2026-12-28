// filid:contract AC-pr-trace-titles
import { describe, expect, it } from 'vitest';
import { readMergeTitle } from '../lib/rules/readMergeTitle';
import { readTitleNumber } from '../lib/rules/readTitleNumber';

describe('numbers in titles', () => {
  it.each([
    ['Fix the parser (#123)', 123],
    ['Fix the parser (#123)  ', 123],
    ['Revert "Fix (#12)" (#34)', 34],
    ['Fix (#12) again', undefined],
    ['Fix #12', undefined],
    ['Fix (#0)', undefined],
    ['Fix (#1234567890)', undefined],
  ])('reads the end of %j', (title, number) => {
    expect(readTitleNumber(title)).toBe(number);
  });

  it.each([
    ['Merge pull request #7 from Ann/fix', { number: 7, owner: 'ann' }],
    ['Merge pull request #7 from ann/fix/deep', { number: 7, owner: 'ann' }],
    ['Merge pull request #7 from fix', { number: 7 }],
    ['See Merge pull request #7 from ann/fix', undefined],
    ['Merge branch main', undefined],
  ])('reads the start of %j', (title, merge) => {
    expect(readMergeTitle(title)).toEqual(merge);
  });
});
