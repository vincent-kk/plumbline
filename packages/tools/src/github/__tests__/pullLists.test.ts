// filid:contract AC-github-pull-lists
import { afterEach, describe, expect, it } from 'vitest';
import type { PullListKind } from '../types/openedPull';
import { clientSetup, REPOSITORY } from './helpers/clientSetup';
import type { SeenRequest } from './helpers/fakeGithub';

const AT = '2026-01-02T03:04:05Z';
const node = (number: number) => ({
  ...{ number, title: `Title ${number}`, updatedAt: AT },
  author: { login: 'ann' },
});
const list = (numbers: readonly number[], next?: string) => ({
  pageInfo: { hasNextPage: next !== undefined, endCursor: next ?? null },
  nodes: numbers.map(node),
});
const sent = (request: SeenRequest | undefined) =>
  JSON.parse(request?.body ?? '{}') as {
    query: string;
    variables: Record<string, unknown>;
  };
const viewer = { login: 'me' };
/** A page with one entry that has other fields. */
const changed = (fields: object) => ({
  ...{ ...list([]), nodes: [{ ...node(1), ...fields }] },
});
const NO_CURSOR = { hasNextPage: true, endCursor: 7 };

describe('the lists of the reviewer', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());

  it.each<[PullListKind['whose'], number]>([
    ['requested', 1],
    ['mine', 2],
    ['all', 3],
  ])(
    'have %s with the numbers of the others in one question',
    async (whose, number) => {
      setup = await clientSetup(() => ({
        body: {
          data: {
            viewer,
            requested: { issueCount: 1, ...list([1], 'c') },
            mine: { issueCount: 2, ...list([2], 'c') },
            repository: { all: { totalCount: 30, ...list([3], 'c') } },
          },
        },
      }));
      const found = await setup.client.pulls(REPOSITORY, {
        ...{ whose, state: 'open' },
      });
      expect(found).toMatchObject({
        ok: true,
        value: {
          ...{ viewer: 'me', next: 'c', pulls: [{ number, author: 'ann' }] },
          counts: { requested: 1, mine: 2, all: 30 },
        },
      });
      expect(setup.server.seen).toHaveLength(1);
      const { query, variables } = sent(setup.server.seen[0]);
      // Only the list that is shown has rows, and none has the slow fields.
      expect(query.match(/nodes/g)).toHaveLength(1);
      expect(query).not.toMatch(/reviewDecision|statusCheckRollup/);
      expect(variables).toEqual({
        ...{ owner: 'o', name: 'r' },
        requested:
          'repo:o/r is:pr is:open review-requested:@me sort:updated-desc',
        mine: 'repo:o/r is:pr is:open author:@me sort:updated-desc',
      });
    },
  );

  it.each<[PullListKind['state'], string, string]>([
    ['open', 'OPEN', 'is:open'],
    ['merged', 'MERGED', 'is:merged'],
    ['closed', 'CLOSED', 'is:closed is:unmerged'],
  ])('have those that are %s', async (state, field, words) => {
    setup = await clientSetup(() => ({ body: {} }));
    await setup.client.pulls(REPOSITORY, { whose: 'all', state });
    const { query, variables } = sent(setup.server.seen[0]);
    expect(query).toContain(`states: ${field},`);
    expect(variables.mine).toContain(` ${words} author:@me`);
  });

  it.each<[PullListKind['whose'], object]>([
    ['all', { repository: { all: { totalCount: 31, ...list([4]) } } }],
    ['mine', { mine: { issueCount: 31, ...list([4]) } }],
  ])('go on with %s alone', async (whose, data) => {
    setup = await clientSetup(() => ({ body: { data: { viewer, ...data } } }));
    const kind = { whose, state: 'open' } as const;
    expect(await setup.client.pulls(REPOSITORY, kind, 'c")')).toEqual({
      ok: true,
      value: {
        viewer: 'me',
        pulls: [
          {
            ...{ number: 4, title: 'Title 4', author: 'ann' },
            updatedAt: Date.parse(AT) / 1000,
          },
        ],
      },
    });
    const { query, variables } = sent(setup.server.seen[0]);
    expect(variables.after).toBe('c")');
    expect(query.match(/first:/g)).toHaveLength(1);
    // GitHub refuses a question that names a value it does not use.
    for (const name of Object.keys(variables)) {
      expect(query.split(`$${name}`).length - 1, name).toBeGreaterThan(1);
    }
  });

  it('are a failure when a number or the name of the user is missing', async () => {
    const all = { totalCount: 1, ...list([3]) };
    const counted = { issueCount: 1, ...list([]) };
    const data = { viewer, requested: counted, mine: counted };
    const wrong = [
      { ...data, repository: { all: list([3]) } },
      { ...data, viewer: null, repository: { all } },
      { ...data, mine: null, repository: { all } },
    ];
    setup = await clientSetup((_, at) => ({ body: { data: wrong[at] } }));
    for (const [at] of wrong.entries()) {
      expect(
        await setup.client.pulls(REPOSITORY, { whose: 'all', state: 'open' }),
      ).toEqual({ ok: false, error: { kind: 'failed', reason: 'malformed' } });
      expect(setup.server.seen).toHaveLength(at + 1);
    }
  });

  it.each<[string, unknown]>([
    ['no list', { ...list([]), nodes: null }],
    ['no page', undefined],
    ['an entry that is none', { ...list([]), nodes: [null] }],
    ['the number 0', list([0])],
    ['a title that is no text', changed({ title: 7 })],
    ['an unreadable time', changed({ updatedAt: 'soon' })],
    ['no word on a next page', { nodes: [node(1)], pageInfo: {} }],
    ['a next page without a cursor', { ...list([1]), pageInfo: NO_CURSOR }],
  ])('are a failure with %s', async (_, all) => {
    const counted = { issueCount: 1, ...list([]) };
    const repository = { all: all && { totalCount: 1, ...all } };
    const data = { viewer, requested: counted, mine: counted, repository };
    setup = await clientSetup(() => ({ body: { data } }));
    expect(
      await setup.client.pulls(REPOSITORY, { whose: 'all', state: 'open' }),
    ).toEqual({ ok: false, error: { kind: 'failed', reason: 'malformed' } });
  });

  it.each<[string, object, object]>([
    [
      'a repository the token may not see',
      { data: { repository: null }, errors: [{ type: 'NOT_FOUND' }] },
      { kind: 'auth-required' },
    ],
    [
      'a limit',
      { errors: [{ type: 'RATE_LIMITED' }] },
      { kind: 'rate-limited', retryAfter: 7 },
    ],
    [
      'another error',
      { data: null, errors: [{}] },
      { kind: 'failed', reason: 'graphql-error' },
    ],
  ])('are a failure at %s', async (_, body, error) => {
    setup = await clientSetup(() => ({
      body,
      headers: { 'retry-after': '7' },
    }));
    expect(
      await setup.client.pulls(REPOSITORY, { whose: 'all', state: 'open' }),
    ).toEqual({ ok: false, error });
  });

  it('wait for the limit when no request is left beside an error', async () => {
    setup = await clientSetup(() => ({
      body: { data: null, errors: [{}] },
      headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '99' },
    }));
    const kind = { whose: 'all', state: 'open' } as const;
    expect(await setup.client.pulls(REPOSITORY, kind)).toEqual({
      ...{ ok: false, error: { kind: 'rate-limited', resetAt: 99 } },
    });
    const stopped = AbortSignal.abort();
    expect(
      await setup.client.pulls(REPOSITORY, kind, undefined, stopped),
    ).toEqual({ ok: false, error: { kind: 'cancelled' } });
    expect(setup.server.seen).toHaveLength(1);
  });

  it('have a title that is no longer than one of GitHub', async () => {
    const title = String.fromCodePoint(0x1f600).repeat(300);
    const all = { totalCount: 1, ...changed({ title }) };
    const data = { viewer, repository: { all } };
    setup = await clientSetup(() => ({ body: { data } }));
    const kind = { whose: 'all', state: 'open' } as const;
    const found = await setup.client.pulls(REPOSITORY, kind, 'c');
    const cut = found.ok ? (found.value.pulls[0]?.title ?? '') : '';
    expect([...cut]).toHaveLength(256);
  });
});

describe('the marks of the rows of a list', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());
  const mark = (reviewDecision: string | null, state?: string) => ({
    reviewDecision,
    commits: {
      nodes: [{ commit: { statusCheckRollup: state ? { state } : null } }],
    },
  });

  it('come in one question, whatever one of them lacks', async () => {
    const at = (alias: string, ...rest: unknown[]) => [
      ...['repository', alias, ...rest],
    ];
    setup = await clientSetup(() => ({
      body: {
        data: {
          repository: {
            p0: mark('APPROVED', 'SUCCESS'),
            p1: mark(null),
            p2: { reviewDecision: 'CHANGES_REQUESTED', commits: null },
            p3: null,
          },
        },
        errors: [
          { type: 'FORBIDDEN', path: at('p2', 'commits', 'nodes', 0) },
          { type: 'NOT_FOUND', path: at('p3') },
        ],
      },
    }));
    expect(await setup.client.pullMarks(REPOSITORY, [9, 8, 7, 6, 9])).toEqual({
      ok: true,
      value: new Map([
        [9, { decision: 'approved', checks: 'passed' }],
        [8, {}],
        [7, { decision: 'changes-requested', checks: 'unknown' }],
      ]),
    });
    expect(setup.server.seen).toHaveLength(1);
    expect(sent(setup.server.seen[0]).variables).toEqual({
      ...{ owner: 'o', name: 'r', n0: 9, n1: 8, n2: 7, n3: 6 },
    });
  });

  it('are a failure when the repository is refused, and nothing without a row', async () => {
    setup = await clientSetup(() => ({
      body: {
        data: { repository: null },
        errors: [{ type: 'NOT_FOUND', path: ['repository'] }],
      },
    }));
    expect(await setup.client.pullMarks(REPOSITORY, [1])).toEqual({
      ...{ ok: false, error: { kind: 'auth-required' } },
    });
    expect(await setup.client.pullMarks(REPOSITORY, [])).toEqual({
      ...{ ok: true, value: new Map() },
    });
    expect(setup.server.seen).toHaveLength(1);
  });
});
