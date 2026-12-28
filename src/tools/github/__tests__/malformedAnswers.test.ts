// filid:contract AC-github-malformed
import { afterEach, describe, expect, it } from 'vitest';
import {
  clientSetup,
  commit,
  REPOSITORY,
  restPull,
} from './helpers/clientSetup';
import type { FakeAnswer } from './helpers/fakeGithub';

const MERGED = '2026-01-02T03:04:05Z';
const PULL = restPull(5, MERGED);
const NODE = {
  number: 1,
  state: 'MERGED',
  mergedAt: MERGED,
  baseRefName: 'main',
  repository: { nameWithOwner: 'o/r' },
};
const graphql = (c0: unknown, extra: object = {}) => ({
  data: { repository: { c0 } },
  ...extra,
});
const connection = (nodes: unknown[], pageInfo: object) =>
  graphql({ associatedPullRequests: { nodes, pageInfo } });
const DONE = { hasNextPage: false, endCursor: null };
const LIMITED = { kind: 'rate-limited' };
const failed = (reason: string) => ({ kind: 'failed', reason });

describe('a 200 that says nothing sure', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());

  it.each<[string, object]>([
    ['no merged_at', { ...PULL, merged_at: undefined }],
    ['an unreadable merged_at', { ...PULL, merged_at: 'soon' }],
    ['no base repository', { ...PULL, base: { ref: 'main', repo: null } }],
    [
      'half a repository name',
      { ...PULL, base: { ref: 'main', repo: { full_name: 'x' } } },
    ],
    [
      'an empty owner',
      { ...PULL, base: { ref: 'main', repo: { full_name: '/r' } } },
    ],
    ['the number 0', { ...PULL, number: 0 }],
  ])('is a failure for a REST entry with %s', async (_, entry) => {
    setup = await clientSetup(() => ({ body: [entry] }));
    expect(await setup.client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual({
      ok: false,
      error: failed('malformed'),
    });
  });

  it.each<[string, FakeAnswer, object]>([
    [
      'a next page without a cursor',
      { body: connection([NODE], { hasNextPage: true, endCursor: null }) },
      failed('malformed'),
    ],
    [
      'an empty owner',
      {
        body: connection(
          [{ ...NODE, repository: { nameWithOwner: '/r' } }],
          DONE,
        ),
      },
      failed('malformed'),
    ],
    [
      'a number no cache entry can hold',
      { body: connection([{ ...NODE, number: 2 ** 32 }], DONE) },
      failed('malformed'),
    ],
    [
      'no page info',
      { body: graphql({ associatedPullRequests: { nodes: [NODE] } }) },
      failed('malformed'),
    ],
    [
      'no word on a next page',
      { body: connection([NODE], { endCursor: null }) },
      failed('malformed'),
    ],
    [
      'errors that are no list',
      { body: graphql(null, { errors: { type: 'X' } }) },
      failed('graphql-error'),
    ],
    [
      'the other name of the limit',
      {
        headers: { 'retry-after': '30' },
        body: graphql(null, { errors: [{ type: 'RATE_LIMIT' }] }),
      },
      { ...LIMITED, retryAfter: 30 },
    ],
    [
      'an error at a limit only the header tells',
      {
        headers: {
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1800000000',
        },
        body: graphql(null, { errors: [{ message: 'limit' }] }),
      },
      { ...LIMITED, resetAt: 1_800_000_000 },
    ],
  ])('is a failure for a GraphQL answer with %s', async (_, answer, error) => {
    setup = await clientSetup(() => answer);
    expect(
      await setup.client.pullsOfCommits(REPOSITORY, [commit('a')]),
    ).toEqual({ ok: false, error });
  });

  it('is an answer when it is whole and the limit was reached with it', async () => {
    setup = await clientSetup(() => ({
      headers: { 'x-ratelimit-remaining': '0' },
      body: connection([NODE], DONE),
    }));
    const answer = await setup.client.pullsOfCommits(REPOSITORY, [commit('a')]);
    expect(answer.ok).toBe(true);
  });
});
