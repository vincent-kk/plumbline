// filid:contract AC-github-answer-fields
import { describe, expect, it } from 'vitest';
import { REPOSITORY } from './helpers/clientSetup';
import { readFullName } from '../lib/pulls/readFullName';
import { readGraphqlPulls } from '../lib/pulls/readGraphqlPulls';
import { readRestPulls } from '../lib/pulls/readRestPulls';
import { refusedCommits } from '../lib/pulls/refusedCommits';

describe('a field of an answer', () => {
  it('names a repository only in the characters GitHub allows', () => {
    expect(readFullName('My-Org/a.b_c')).toEqual({
      owner: 'My-Org',
      repo: 'a.b_c',
    });
    for (const value of [
      undefined,
      null,
      7,
      'o',
      '/r',
      'o/',
      'o/r/s',
      'o/..',
      './r',
      'o/r r',
      'o/r)[x](command:open)',
      'o/r\n',
    ]) {
      expect(readFullName(value), String(value)).toBeUndefined();
    }
  });

  it('makes a GraphQL answer a failure when its repository name is another', () => {
    const node = {
      number: 1,
      state: 'OPEN',
      baseRefName: 'main',
      repository: { nameWithOwner: 'o/r)[x](command:open)' },
    };
    const pulls = { nodes: [node], pageInfo: { hasNextPage: false } };
    const body = {
      data: { repository: { c0: { associatedPullRequests: pulls } } },
    };
    expect(readGraphqlPulls(body, 1, REPOSITORY)).toEqual({
      kind: 'failed',
      reason: 'malformed',
    });
  });

  it('makes a REST answer a failure alike, and for a number that is no whole one', () => {
    const asked = {
      host: 'github.com',
      kind: 'github',
      owner: 'o',
      repo: 'r',
    } as const;
    const read = (name: string, number: number) =>
      readRestPulls(
        [
          {
            number,
            state: 'open',
            merged_at: null,
            base: { ref: 'main', repo: { full_name: name } },
          },
        ],
        asked,
      )?.pulls.length;
    expect(read('o/r', 1)).toBe(1);
    expect(read('o/r)[x](command:open)', 1)).toBeUndefined();
    expect(read('o/r', 1.5)).toBeUndefined();
  });

  it.each([
    ['trunk', 'trunk'],
    ['release/2.x', 'release/2.x'],
    ['a\u0000b', undefined],
    ['a b', undefined],
    ['a..b', undefined],
    ['a@{1}', undefined],
    [7, undefined],
  ])('takes the default branch %j only when git allows it', (name, taken) => {
    const pull = {
      ...{ number: 1, state: 'open', merged_at: null },
      base: { ref: 'main', repo: { full_name: 'o/r', default_branch: name } },
    };
    const asked = { ...REPOSITORY, owner: 'o', repo: 'r' };
    expect(readRestPulls([pull], asked)?.defaultBranch).toBe(taken);
    const body = { data: { repository: { defaultBranchRef: { name } } } };
    const read = readGraphqlPulls(body, 0, REPOSITORY);
    expect(read).toEqual({ pages: [], ...(taken && { defaultBranch: taken }) });
  });

  it('names no refused commit when the errors are no list', () => {
    expect(refusedCommits({ message: 'x' })).toBeUndefined();
  });
});
