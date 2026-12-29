// filid:contract AC-github-failures
import { afterEach, describe, expect, it } from 'vitest';
import { isAnswered } from '../lib/http/isAnswered';
import { clientSetup, commit, REPOSITORY } from './helpers/clientSetup';
import type { FakeAnswer } from './helpers/fakeGithub';

/** Text the server puts in every refusal; it must reach neither a result nor the log. */
const SERVER_TEXT = 'https://user:planted@example.invalid/';

describe('failures', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>> | undefined;
  afterEach(() => setup?.dispose());

  /** The failure of one lookup of each API under the same answer. */
  const failuresOf = async (answer: FakeAnswer) => {
    setup = await clientSetup(() => answer);
    const { client } = setup;
    const answers = [
      await client.pullsOfCommit(REPOSITORY, commit('a')),
      await client.pullsOfCommits(REPOSITORY, [commit('a')]),
    ];
    return answers.map((one) => (one.ok ? one.value : one.error));
  };

  it.each<[boolean, string, FakeAnswer | 'broken']>([
    [true, 'a refusal', { status: 403 }],
    [true, 'an error of the server', { status: 502 }],
    [true, 'an error in a 200', { body: { errors: [{ type: 'INTERNAL' }] } }],
    [true, 'a page of a proxy', { body: 'x' }],
    [false, 'a limit', { status: 429 }],
    [false, 'a connection that breaks', 'broken'],
  ])('tells whether the server answered (%s): %s', async (is, _, answer) => {
    setup = await clientSetup(() => (answer === 'broken' ? {} : answer));
    if (answer === 'broken') {
      setup.server.dispose();
    }
    const asked = [commit('a')];
    const said = await setup.client.pullsOfCommits(REPOSITORY, asked);
    expect(said.ok ? undefined : isAnswered(said.error)).toBe(is);
  });

  it.each<[string, FakeAnswer, object]>([
    ['403', { status: 403 }, { kind: 'auth-required' }],
    ['a hidden repository', { status: 404 }, { kind: 'auth-required' }],
    [
      '429',
      {
        status: 429,
        headers: {
          'retry-after': 'Fri, 01 Jan 2027 00:00:00 GMT',
          'x-ratelimit-remaining': '12',
          'x-ratelimit-reset': '1800000000',
        },
      },
      { kind: 'rate-limited' },
    ],
    [
      'an empty limit',
      {
        status: 403,
        headers: {
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1800000000',
        },
      },
      { kind: 'rate-limited', resetAt: 1_800_000_000 },
    ],
    [
      'a secondary limit',
      {
        status: 403,
        headers: {
          'retry-after': '90',
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1800000000',
        },
      },
      { kind: 'rate-limited', retryAfter: 90 },
    ],
    [
      'a limit GitHub only words',
      { status: 403, headers: { 'x-worded': 'secondary rate limit' } },
      { kind: 'rate-limited' },
    ],
    ['502', { status: 502 }, { kind: 'failed', reason: 'status-502' }],
  ])('tells %s', async (_, answer, failure) => {
    const worded =
      answer === 'never' ? undefined : answer.headers?.['x-worded'];
    const body = { message: `${worded ?? ''} ${SERVER_TEXT}` };
    const failures = await failuresOf(
      answer === 'never' ? answer : { ...answer, body },
    );
    expect(failures).toEqual([failure, failure]);
    expect(setup?.ends.map((end) => end.failure)).toEqual(
      failures.map((one) => 'kind' in one && one.kind),
    );
    for (const end of setup?.ends ?? []) {
      expect(Object.keys(end).sort()).toEqual([
        'durationMs',
        'failure',
        'question',
        'status',
      ]);
    }
    expect(JSON.stringify([failures, setup?.ends])).not.toMatch(
      /planted|token-|example/,
    );
  });

  it.each<[string, unknown]>([
    ['text', '<html>proxy</html>'],
    ['another shape', { unexpected: true }],
    ['an entry without a number', [{ state: 'open', base: { ref: 'main' } }]],
  ])(
    'takes a 200 with %s for a failure, not for no pull request',
    async (_, body) => {
      expect(await failuresOf({ body })).toMatchObject([
        { kind: 'failed' },
        { kind: 'failed' },
      ]);
    },
  );

  it.each([
    ['RATE_LIMITED', { kind: 'rate-limited' }],
    ['NOT_FOUND', { kind: 'auth-required' }],
    ['FORBIDDEN', { kind: 'auth-required' }],
    ['SERVICE_UNAVAILABLE', { kind: 'failed', reason: 'graphql-error' }],
  ])('tells the GraphQL error %s of a 200', async (type, failure) => {
    const [, graphql] = await failuresOf({
      body: { data: { repository: { c0: null } }, errors: [{ type }] },
    });
    expect(graphql).toEqual(failure);
  });

  it('gives the code of a network error', async () => {
    setup = await clientSetup(() => ({ body: [] }));
    setup.server.dispose();
    expect(await setup.client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual({
      ok: false,
      error: { kind: 'failed', reason: 'ECONNREFUSED' },
    });
    expect(setup.ends).toMatchObject([{ failure: 'failed' }]);
  });
});
