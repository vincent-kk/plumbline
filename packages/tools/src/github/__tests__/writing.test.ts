// filid:contract AC-github-writing
import { afterEach, describe, expect, it } from 'vitest';
import type { Arrived, NewReview, ViewedMark } from '../types/writing';
import { clientSetup, commit, REPOSITORY } from './helpers/clientSetup';
import type { FakeAnswer, SeenRequest } from './helpers/fakeGithub';

const AT = '2026-01-02T03:04:05Z';
const REVIEW: NewReview = {
  ...{ commit: commit('b'), verdict: 'request-changes', body: 'No "{ x }"' },
  comments: [
    { path: 'a.txt', line: 4, body: 'Why?' },
    { path: 'b.txt', line: 9, startLine: 7, body: '$m0' },
  ],
};
const marks = (count: number): ViewedMark[] =>
  Array.from({ length: count }, (_, at) => ({
    ...{ path: `f${at}`, isViewed: at % 2 === 0 },
  }));

const sent = (request: SeenRequest | undefined) =>
  JSON.parse(request?.body ?? '{}') as {
    query: string;
    variables: Record<string, Record<string, unknown>>;
  };
const isWrite = (request: SeenRequest) =>
  sent(request).query.startsWith('mutation');
const before = (more: object = {}): FakeAnswer => ({
  body: {
    data: {
      viewer: { login: 'me' },
      repository: {
        pullRequest: { id: 'PR_7', headRefOid: commit('b'), ...more },
      },
    },
  },
});
/** The answer to all parts of a request, some of them replaced. */
const done = (request: SeenRequest, replaced: object = {}) => ({
  ...Object.fromEntries(
    Object.keys(sent(request).variables).map((name) => [
      name,
      name === 'review'
        ? { pullRequestReview: { id: 'PRR_1' } }
        : { clientMutationId: null },
    ]),
  ),
  ...replaced,
});

describe('what writes to GitHub', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());
  const start = async (write: (request: SeenRequest) => FakeAnswer) => {
    setup = await clientSetup((request) =>
      isWrite(request) ? write(request) : before(),
    );
    const opened = await setup.client.openWriting(REPOSITORY, 7);
    if (!opened.ok || opened.value === undefined) {
      throw new Error('not opened');
    }
    const arrived: Arrived[] = [];
    const { send } = opened.value;
    return {
      arrived,
      send: (count: number, review?: NewReview) =>
        send(
          { marks: marks(count), ...(review && { review }) },
          async (one) => void arrived.push(one),
        ),
      writes: () => setup.server.seen.filter(isWrite),
    };
  };

  it('is a review and its marks, whose texts are values and nothing else', async () => {
    const { arrived, send, writes } = await start((request) => ({
      body: { data: done(request) },
    }));
    expect(await send(2, REVIEW)).toBeUndefined();
    expect(arrived).toEqual([{ review: 'PRR_1', marks: marks(2) }]);
    const [write] = writes();
    expect(sent(write)).toEqual({
      query:
        'mutation ($review: AddPullRequestReviewInput!, $m0: MarkFileAsViewedInput!, $m1: UnmarkFileAsViewedInput!) { review: addPullRequestReview(input: $review) { pullRequestReview { id } } m0: markFileAsViewed(input: $m0) { clientMutationId } m1: unmarkFileAsViewed(input: $m1) { clientMutationId } }',
      variables: {
        review: {
          ...{ pullRequestId: 'PR_7', commitOID: commit('b') },
          ...{ event: 'REQUEST_CHANGES', body: 'No "{ x }"' },
          threads: [
            { path: 'a.txt', line: 4, side: 'RIGHT', body: 'Why?' },
            {
              ...{ path: 'b.txt', line: 9, side: 'RIGHT', body: '$m0' },
              ...{ startLine: 7, startSide: 'RIGHT' },
            },
          ],
        },
        m0: { pullRequestId: 'PR_7', path: 'f0' },
        m1: { pullRequestId: 'PR_7', path: 'f1' },
      },
    });
  });

  it.each([
    ['a review with 214 marks', 214, REVIEW, [51, 50, 50, 50, 14]],
    ['50 marks', 50, undefined, [50]],
    ['a review alone', 0, REVIEW, [1]],
    ['nothing', 0, undefined, []],
  ])('takes as few requests as it may: %s', async (_, count, review, parts) => {
    let isRunning = false;
    const { arrived, send, writes } = await start((request) => {
      expect(isRunning).toBe(false);
      isRunning = true;
      setTimeout(() => (isRunning = false), 5);
      return { body: { data: done(request) }, afterMs: 10 };
    });
    expect(await send(count, review)).toBeUndefined();
    const sizes = writes().map(
      (one) => Object.keys(sent(one).variables).length,
    );
    expect(sizes).toEqual(parts);
    expect(arrived.flatMap((one) => one.marks)).toEqual(marks(count));
  });

  const typed = (alias: string, type = 'UNPROCESSABLE') => ({
    ...{ type, path: [alias], message: `No to ${alias}` },
  });
  it.each<[string, (request: SeenRequest) => FakeAnswer, unknown, Arrived[]]>([
    [
      'a review that is refused beside marks',
      (one) => ({
        body: { data: done(one, { review: null }), errors: [typed('review')] },
      }),
      { kind: 'refused', words: ['No to review'] },
      [{ marks: marks(50) }],
    ],
    [
      'a mark that is refused',
      (one) => ({
        body: { data: done(one, { m1: null }), errors: [typed('m1')] },
      }),
      { kind: 'refused', words: ['No to m1'] },
      [
        {
          review: 'PRR_1',
          marks: marks(50).filter(({ path }) => path !== 'f1'),
        },
      ],
    ],
    [
      'a request that is refused as a whole',
      () => ({ body: { errors: [{ extensions: {}, message: 'No' }] } }),
      { kind: 'refused', words: ['No'] },
      [],
    ],
    [
      'a server that does not know what is written',
      () => ({
        body: {
          errors: ['m0', 'm1'].map((name) => ({
            path: ['mutation', name],
            extensions: { code: 'undefinedField' },
            message: 'Unknown field',
          })),
        },
      }),
      { kind: 'refused', words: ['Unknown field'] },
      [],
    ],
    [
      'an error without a type at the last request before a limit',
      () => ({
        headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '9' },
        body: { data: null, errors: [{ message: 'Went wrong' }] },
      }),
      { kind: 'unknown', isReview: true },
      [],
    ],
    [
      'a review that was made and may not be seen',
      (one) => ({
        body: {
          data: done(one, { review: { pullRequestReview: null } }),
          errors: [
            { type: 'FORBIDDEN', path: ['review', 'pullRequestReview'] },
          ],
        },
      }),
      { kind: 'unknown', isReview: true },
      [{ marks: marks(50) }],
    ],
    [
      'a proxy that gave up',
      () => ({ status: 408 }),
      { kind: 'unknown', isReview: true },
      [],
    ],
    [
      'a limit in a good answer',
      () => ({ body: { errors: [{ type: 'RATE_LIMITED' }] } }),
      { kind: 'not-sent', failure: { kind: 'rate-limited' } },
      [],
    ],
    [
      'a limit',
      () => ({ status: 403, headers: { 'retry-after': '9' } }),
      { kind: 'not-sent', failure: { kind: 'rate-limited', retryAfter: 9 } },
      [],
    ],
    [
      'a token that ended',
      () => ({ status: 401 }),
      { kind: 'not-sent', failure: { kind: 'auth-required' } },
      [],
    ],
    [
      'a request that is none',
      () => ({ status: 400 }),
      {
        kind: 'not-sent',
        failure: { kind: 'failed', reason: 'status-400' },
      },
      [],
    ],
    [
      'a server that gave up',
      () => ({ status: 502 }),
      { kind: 'unknown', isReview: true },
      [],
    ],
    [
      'a body that is none',
      () => ({ body: '<html>' }),
      { kind: 'unknown', isReview: true },
      [],
    ],
    [
      'an error without a type',
      () => ({ body: { data: null, errors: [{ message: 'Went wrong' }] } }),
      { kind: 'unknown', isReview: true },
      [],
    ],
    [
      'a mark of which nothing is said',
      (one) => ({ body: { data: done(one, { m1: null }) } }),
      { kind: 'unknown', isReview: false },
      [
        {
          review: 'PRR_1',
          marks: marks(50).filter(({ path }) => path !== 'f1'),
        },
      ],
    ],
  ])(
    'ends with the first request after %s',
    async (_, answer, failure, parts) => {
      const { arrived, send, writes } = await start(answer);
      expect(await send(60, REVIEW)).toEqual(failure);
      expect(arrived).toEqual(parts);
      expect(writes()).toHaveLength(1);
      const words = JSON.stringify(setup.ends);
      expect(words).not.toMatch(/No|wrong|token-/);
      expect(setup.ends.at(-1)).toMatchObject({ question: 'write' });
      expect(setup.ends.at(-1)).toHaveProperty('failure');
    },
  );

  it('says of the marks alone that nobody knows once the review has arrived', async () => {
    let count = 0;
    const { arrived, send } = await start((request) =>
      (count += 1) === 1 ? { body: { data: done(request) } } : { status: 504 },
    );
    expect(await send(60, REVIEW)).toEqual({
      kind: 'unknown',
      isReview: false,
    });
    expect(arrived).toHaveLength(1);
  });

  it('goes out with the token whose account was told', async () => {
    let refusals = 1;
    setup = await clientSetup((request) =>
      isWrite(request)
        ? { status: 401 }
        : (refusals -= 1) === 0
          ? { status: 401 }
          : before(),
    );
    const opened = await setup.client.openWriting(REPOSITORY, 7);
    expect(opened).toMatchObject({
      value: { viewer: 'me', head: commit('b'), reviews: [] },
    });
    // The question of another one reads the tokens anew meanwhile.
    setup.client.forgetTokens();
    await setup.client.openWriting(REPOSITORY, 7);
    const writing = opened.ok ? opened.value : undefined;
    await writing?.send({ marks: marks(1) }, async () => undefined);
    const tokens = setup.server.seen.map((one) => one.headers.authorization);
    expect(tokens).toEqual([
      ...['Bearer token-1', 'Bearer token-2', 'Bearer token-3'],
      'Bearer token-2',
    ]);
  });

  describe('looks for the reviews of an account', () => {
    const past = (more: object = {}) => ({
      ...{ id: 'PRR_9', viewerDidAuthor: true, state: 'APPROVED', body: 'Ok' },
      ...{ createdAt: AT, commit: { oid: commit('b') } },
      comments: {
        totalCount: 1,
        nodes: [{ path: 'a.txt', originalLine: 4, body: 'Why?' }],
      },
      ...more,
    });
    const lookUp = async (...nodes: unknown[]) => {
      setup = await clientSetup(() => before({ reviews: { nodes } }));
      return setup.client.openWriting(REPOSITORY, 7, 'me');
    };

    it('and tells what each says', async () => {
      const found = await lookUp(
        past(),
        past({ id: 'PRR_10', state: 'DISMISSED', commit: null }),
        ...[past({ state: 'PENDING' }), past({ viewerDidAuthor: false })],
      );
      const said = {
        ...{ body: 'Ok', createdAt: Date.parse(AT) / 1000, commentCount: 1 },
        comments: [{ path: 'a.txt', line: 4, body: 'Why?' }],
      };
      expect(found).toMatchObject({ ok: true });
      expect(found.ok && found.value?.reviews).toEqual([
        { ...said, id: 'PRR_9', commit: commit('b'), verdict: 'approve' },
        { ...said, id: 'PRR_10' },
      ]);
      const [asked] = setup.server.seen;
      expect(sent(asked).variables).toEqual({
        ...{ owner: 'o', name: 'r', number: 7, author: 'me' },
      });
    });

    it.each([
      ['no time', { createdAt: 'soon' }],
      ['another state', { state: 'NEW' }],
      ['no comments', { comments: null }],
    ])('and fails for one with %s', async (_, more) => {
      expect(await lookUp(past(more))).toEqual({
        ok: false,
        error: { kind: 'failed', reason: 'malformed' },
      });
    });
  });

  it.each([
    [{ Date: 'Tue, 01 Jan 2030 00:00:09 GMT' }, 1_893_456_009],
    [{ Date: 'soon' }, undefined],
  ])('tells the time of GitHub: %j', async (headers, answeredAt) => {
    setup = await clientSetup(() => ({ ...(before() as object), headers }));
    const opened = await setup.client.openWriting(REPOSITORY, 7);
    expect(opened.ok && opened.value?.answeredAt).toBe(answeredAt);
  });

  it('is nothing for a number that is none', async () => {
    setup = await clientSetup(() => ({
      body: {
        data: { viewer: { login: 'me' }, repository: { pullRequest: null } },
        errors: [{ type: 'NOT_FOUND', path: ['repository', 'pullRequest'] }],
      },
    }));
    expect(await setup.client.openWriting(REPOSITORY, 7)).toEqual({
      ...{ ok: true, value: undefined },
    });
    await expect(setup.client.openWriting(REPOSITORY, 0)).rejects.toThrow(
      TypeError,
    );
  });
});
