// filid:contract AC-github-refused-commits
import { afterEach, describe, expect, it } from 'vitest';
import { clientSetup, commit, REPOSITORY } from './helpers/clientSetup';

const FOUND = {
  associatedPullRequests: {
    nodes: [],
    pageInfo: { hasNextPage: false, endCursor: null },
  },
};
const error = (...path: unknown[]) => ({ type: 'FORBIDDEN', path });
const FAILED = { kind: 'failed', reason: 'forbidden' };
const AUTH = { kind: 'auth-required' };

describe('a batch with commits the token may not see', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());

  it.each<[string, number, unknown[], object]>([
    ['one of two commits', 2, [error('repository', 'c1')], FAILED],
    [
      'a field below one of them',
      2,
      [error('repository', 'c1', 'associatedPullRequests', 'nodes', 0)],
      FAILED,
    ],
    ['the only commit', 1, [error('repository', 'c0')], FAILED],
    [
      'every commit',
      2,
      [error('repository', 'c0'), error('repository', 'c1')],
      AUTH,
    ],
    ['the repository', 2, [error('repository')], AUTH],
    ['another field', 2, [error('repository', 'defaultBranchRef')], AUTH],
    ['nothing by name', 2, [{ type: 'FORBIDDEN' }], AUTH],
    [
      'a commit and the repository',
      3,
      [error('repository', 'c1'), error('repository')],
      AUTH,
    ],
  ])('answers an error about %s', async (_, count, errors, failure) => {
    setup = await clientSetup(() => ({
      body: { data: { repository: { c0: FOUND, c1: null } }, errors },
    }));
    const asked = ['a', 'b', 'c'].slice(0, count).map(commit);
    expect(await setup.client.pullsOfCommits(REPOSITORY, asked)).toEqual({
      ok: false,
      error: failure,
    });
  });
});
