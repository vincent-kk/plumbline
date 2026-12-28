// filid:contract AC-github-opened-pull
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PullNext } from '../types/openedPull';
import { clientSetup, commit, REPOSITORY } from './helpers/clientSetup';
import type { FakeAnswer, SeenRequest } from './helpers/fakeGithub';
import { pageOf } from './helpers/pageOf';

const AT = '2026-01-02T03:04:05Z';
const SECONDS = Date.parse(AT) / 1000;

interface Asked {
  readonly query: string;
  readonly variables: Record<string, unknown>;
}
const sent = (request: SeenRequest | undefined) =>
  JSON.parse(request?.body ?? '{}') as Asked;
/** One page of the files, from the end that the question names; its fields have the names that the question gives them. */
const filesOf = (count: number, { query, variables }: Asked) => {
  if (!query.includes('files(last: 100')) {
    return pageOf(count, { after: variables.files }, file);
  }
  const asked = { isFromEnd: true, before: variables.before };
  const { nodes, pageInfo } = pageOf(count, asked, file);
  const { hasPreviousPage, startCursor } = pageInfo;
  return {
    nodes,
    pageInfo: { hasNextPage: hasPreviousPage, endCursor: startCursor },
  };
};
const file = (at: number) => ({
  path: `f${at}`,
  viewerViewedState: ['VIEWED', 'UNVIEWED', 'DISMISSED'][at % 3],
});
const thread = (at: number) => ({
  ...{ isResolved: false, isOutdated: true, path: `f${at}`, line: at + 1 },
  ...{ startLine: null, diffSide: 'RIGHT' },
  comments: {
    totalCount: 1,
    nodes: [
      {
        ...{ author: { login: 'bob' }, body: '<b>&', createdAt: AT },
        pullRequestReview: { id: 'PRR_1' },
      },
      { body: 'Answer', createdAt: AT, pullRequestReview: { id: 'PRR_2' } },
    ],
  },
});
const PULL = {
  ...{ number: 7, title: 'Work', state: 'OPEN', id: 'PR_7' },
  ...{ baseRefName: 'main', baseRefOid: commit('a'), headRefOid: commit('b') },
  ...{ mergeCommit: null, changedFiles: 1, additions: 2, deletions: 3 },
  ...{ bodyHTML: '<p>Hello</p>', author: { login: 'ann' }, updatedAt: AT },
  ...{ viewerDidAuthor: false, headRefName: 'work', all: { totalCount: 4 } },
  ...{ isCrossRepository: false, headRef: { id: 'REF_7' } },
  reviewDecision: 'APPROVED',
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'PENDING' } } }] },
};
/** Answers as GitHub does, over so many files and conversations. */
const answers =
  (files: number, threads: number, more: object = {}) =>
  (request: SeenRequest): FakeAnswer => {
    const asked = sent(request);
    const { query, variables } = asked;
    const pullRequest = {
      ...{ ...PULL, changedFiles: files },
      ...(query.includes('files(') && { files: filesOf(files, asked) }),
      ...(query.includes('reviewThreads(') && {
        reviewThreads: pageOf(threads, { after: variables.threads }, thread),
      }),
      ...more,
    };
    const viewer = { login: 'me' };
    return { body: { data: { viewer, repository: { pullRequest } } } };
  };
/** The error of a server that does not know a field. */
const unknownField = (fieldName: string) => ({
  message: `Field '${fieldName}' doesn't exist on type 'PullRequest'`,
  extensions: { code: 'undefinedField', typeName: 'PullRequest', fieldName },
});

describe('a pull request that is opened', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());
  const open = () => setup.client.openedPull(REPOSITORY, 7);

  it('is told whole by one question', async () => {
    setup = await clientSetup(answers(2, 1));
    expect(await open()).toEqual({
      ok: true,
      value: {
        facts: {
          ...{ number: 7, title: 'Work', state: 'open' },
          ...{ base: { name: 'main', commit: commit('a') }, head: commit('b') },
          ...{ files: 2, additions: 2, deletions: 3 },
        },
        ...{ id: 'PR_7', viewer: 'me', isMine: false, author: 'ann' },
        ...{ branch: 'work', isFromFork: false, isBranchGone: false },
        ...{ updatedAt: SECONDS, commits: 4, missing: [] },
        ...{ bodyHtml: '<p>Hello</p>', decision: 'approved' },
        checks: 'pending',
        viewed: new Map([
          ['f0', 'viewed'],
          ['f1', 'unviewed'],
        ]),
        threads: [
          {
            ...{ path: 'f0', line: 1, side: 'head', isResolved: false },
            ...{ isOutdated: true, commentCount: 1 },
            comments: [
              { author: 'bob', body: '<b>&', createdAt: SECONDS },
              { body: 'Answer', createdAt: SECONDS },
            ],
            review: 'PRR_1',
          },
        ],
      },
    });
    expect(setup.server.seen).toHaveLength(1);
    expect(sent(setup.server.seen[0]).variables).toEqual({
      ...{ owner: 'o', name: 'r', number: 7 },
    });
  });

  /** Reads all that the answer had no room for; how often `morePull` was asked is in `steps`. */
  const readAll = async () => {
    const opened = await open();
    if (!opened.ok || opened.value === undefined) {
      throw new Error('not opened');
    }
    const viewed = new Map(opened.value.viewed);
    const talks = [...opened.value.threads];
    let next: PullNext | undefined = opened.value.next;
    let steps = 0;
    while (next !== undefined) {
      const more = await setup.client.morePull(REPOSITORY, 7, next);
      if (!more.ok) {
        throw new Error(more.error.kind);
      }
      steps += 1;
      more.value.viewed.forEach((state, path) => viewed.set(path, state));
      talks.push(...more.value.threads);
      next = more.value.next;
    }
    return { viewed, talks, steps };
  };

  it.each([
    [100, 0, 1, 0],
    [200, 0, 2, 1],
    [214, 0, 3, 1],
    [214, 150, 3, 1],
    [214, 350, 5, 3],
    [3, 101, 2, 1],
    [900, 0, 11, 5],
    [1000, 0, 11, 5],
    [3000, 0, 31, 15],
  ])(
    'with %i files and %i conversations takes %i questions in %i steps after the first',
    async (files, threads, questions, steps) => {
      setup = await clientSetup(answers(files, threads));
      const read = await readAll();
      expect([read.viewed.size, read.talks.length]).toEqual([files, threads]);
      expect(read.viewed.get(`f${files - 1}`)).toBe(
        ['viewed', 'unviewed', 'dismissed'][(files - 1) % 3],
      );
      expect(setup.server.seen).toHaveLength(questions);
      expect(read.steps).toBe(steps);
    },
  );

  it('has its files asked for from both ends at the same time', async () => {
    setup = await clientSetup(() => 'never');
    const next = { files: '100', fromEnd: {} };
    const stop = new AbortController();
    const more = setup.client.morePull(REPOSITORY, 7, next, stop.signal);
    await vi.waitFor(() => expect(setup.server.seen).toHaveLength(2));
    stop.abort();
    expect(await more).toEqual({ ok: false, error: { kind: 'cancelled' } });
  });

  /** Changes how GitHub answers a question that goes from the end. */
  const withEnd = (
    count: number,
    ofEnd: (given: FakeAnswer) => FakeAnswer,
    ofStart: (request: SeenRequest) => FakeAnswer = answers(count, 0),
  ) =>
    clientSetup((request) =>
      request.body.includes('files(last: 100')
        ? ofEnd(answers(count, 0)(request))
        : ofStart(request),
    );

  it('is read from the start alone when the end fails or has nothing', async () => {
    setup = await withEnd(500, () => ({ status: 502 }));
    expect((await readAll()).viewed.size).toBe(500);
    expect(setup.server.seen).toHaveLength(6);
    setup.dispose();
    const files = { nodes: [], pageInfo: { hasNextPage: false } };
    const body = { data: { repository: { pullRequest: { files } } } };
    setup = await withEnd(500, () => ({ body }));
    expect((await readAll()).viewed.size).toBe(500);
    expect(setup.server.seen).toHaveLength(6);
  });

  it('is read whole when GitHub ends the files from the start too early', async () => {
    const all = answers(700, 0);
    const cut = (request: SeenRequest) => {
      const { variables } = sent(request);
      const files = pageOf(300, { after: variables.files }, file);
      return variables.files === '200'
        ? answers(700, 0, { files })(request)
        : all(request);
    };
    setup = await withEnd(700, (given) => given, cut);
    const { steps, viewed } = await readAll();
    expect(viewed.size).toBe(700);
    // The last one has the file at which those from the start ended.
    expect(steps).toBe(5);
    expect(setup.server.seen).toHaveLength(8);
  });

  it('fails with the files that only the end can still give', async () => {
    setup = await withEnd(700, () => ({ status: 502 }));
    const next = { fromEnd: { before: '401', reached: 'f400', until: 'f299' } };
    expect(await setup.client.morePull(REPOSITORY, 7, next)).toEqual({
      ok: false,
      error: { kind: 'failed', reason: 'status-502' },
    });
  });

  it('is asked for once more without what an older server does not know, which is remembered', async () => {
    const known = answers(1, 1);
    setup = await clientSetup((request) =>
      request.body.includes('viewerViewedState')
        ? {
            body: {
              errors: [
                unknownField('viewerViewedState'),
                unknownField('isOutdated'),
              ],
            },
          }
        : known(request),
    );
    const told = { missing: ['viewed', 'threads'], checks: 'pending' };
    expect(await open()).toMatchObject({ ok: true, value: told });
    expect(setup.server.seen).toHaveLength(2);
    expect(await open()).toMatchObject({
      value: { ...told, viewed: new Map(), threads: [] },
    });
    expect(setup.server.seen).toHaveLength(3);
  });

  it('has its conversations without the review of each when GitHub does not name one', async () => {
    const nodes = [{ body: 'Hm', createdAt: AT, pullRequestReview: null }];
    const one = { ...thread(0), comments: { totalCount: 1, nodes } };
    const reviewThreads = pageOf(1, {}, () => one);
    setup = await clientSetup(answers(1, 1, { reviewThreads }));
    const opened = await open();
    const [told] = (opened.ok && opened.value?.threads) || [];
    expect(told?.comments).toHaveLength(1);
    expect(told).not.toHaveProperty('review');
  });

  it('opens without conversations on a server that cannot tell the review of one', async () => {
    const known = answers(1, 1);
    setup = await clientSetup((request) =>
      request.body.includes('pullRequestReview')
        ? { body: { errors: [unknownField('pullRequestReview')] } }
        : known(request),
    );
    const told = { missing: ['threads'], threads: [] };
    expect(await open()).toMatchObject({ ok: true, value: told });
  });

  it('is a failure when the server lacks what a review cannot do without', async () => {
    setup = await clientSetup(() => ({
      body: { errors: [unknownField('viewerViewedState'), unknownField('id')] },
    }));
    const error = { kind: 'failed', reason: 'graphql-error' };
    expect(await open()).toEqual({ ok: false, error });
    expect(setup.server.seen).toHaveLength(1);
  });

  it('says whether its branch is of a fork, and whether it was deleted', async () => {
    const about = async (more: object) => {
      setup = await clientSetup(answers(1, 0, more));
      const opened = await open();
      setup.dispose();
      return opened.ok && opened.value
        ? [opened.value.isFromFork, opened.value.isBranchGone]
        : opened;
    };
    expect(await about({ isCrossRepository: true })).toEqual([true, false]);
    expect(await about({ headRef: null })).toEqual([false, true]);
    // Neither may pass for the other when GitHub does not say it.
    const malformed = { ok: false, error: { kind: 'failed' } };
    expect(await about({ isCrossRepository: null })).toMatchObject(malformed);
    expect(await about({ headRef: undefined })).toMatchObject(malformed);
    setup = await clientSetup(answers(1, 0));
  });

  it('opens also when the branch of a fork is closed to the token', async () => {
    const closed = {
      ...{ type: 'FORBIDDEN', message: 'Resource protected by organization' },
      path: ['repository', 'pullRequest', 'headRef'],
    };
    const more = { isCrossRepository: true, headRef: null };
    const refusing = (errors: readonly object[]) => (request: SeenRequest) => {
      const given = answers(1, 0, more)(request);
      return given === 'never'
        ? given
        : { body: { ...(given.body as object), errors } };
    };
    setup = await clientSetup(refusing([closed]));
    expect(await open()).toMatchObject({
      ok: true,
      value: { isFromFork: true, checks: 'pending' },
    });
    setup.dispose();
    const inside = { ...closed, path: [...closed.path, 'id'] };
    setup = await clientSetup(refusing([inside]));
    expect(await open()).toMatchObject({ ok: true });
    setup.dispose();
    const checks = ['repository', 'pullRequest', 'commits', 'nodes', 0];
    setup = await clientSetup(refusing([closed, { ...closed, path: checks }]));
    expect(await open()).toMatchObject({
      ok: true,
      value: { isFromFork: true, checks: 'unknown' },
    });
    setup.dispose();
    const all = ['repository', 'pullRequest'];
    setup = await clientSetup(refusing([closed, { ...closed, path: all }]));
    expect(await open()).toMatchObject({ ok: false });
  });

  it('has unknown checks when the token may not see them', async () => {
    setup = await clientSetup((request) => {
      const given = answers(1, 0, { commits: { nodes: [null] } })(request);
      const path = ['repository', 'pullRequest', 'commits', 'nodes', 0];
      const errors = [{ type: 'FORBIDDEN', path }];
      return given === 'never'
        ? given
        : { body: { ...(given.body as object), errors } };
    });
    expect(await open()).toMatchObject({ value: { checks: 'unknown' } });
  });

  it('is nothing when there is none of its number', async () => {
    setup = await clientSetup(() => ({
      body: {
        data: { viewer: { login: 'me' }, repository: { pullRequest: null } },
        errors: [{ type: 'NOT_FOUND', path: ['repository', 'pullRequest'] }],
      },
    }));
    expect(await open()).toEqual({ ok: true, value: undefined });
    await expect(setup.client.openedPull(REPOSITORY, 0)).rejects.toThrow(
      TypeError,
    );
  });

  it.each<[string, object]>([
    ['no description', { bodyHTML: null }],
    ['a commit that is no id', { headRefOid: '--upload-pack=x' }],
    ['no word on further files', { files: { nodes: [], pageInfo: {} } }],
    ['a conversation without a side', { reviewThreads: { nodes: [{}] } }],
    ['no word on who wrote it', { viewerDidAuthor: undefined }],
  ])('is a failure with %s', async (_, more) => {
    setup = await clientSetup(answers(1, 1, more));
    expect(await open()).toEqual({
      ok: false,
      error: { kind: 'failed', reason: 'malformed' },
    });
  });
});
