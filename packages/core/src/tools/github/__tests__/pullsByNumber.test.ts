// filid:contract AC-github-numbers
import { afterEach, describe, expect, it } from 'vitest';
import { clientSetup, REPOSITORY } from './helpers/clientSetup';

const node = (number: number) => ({
  __typename: 'PullRequest',
  number,
  title: `Title ${number}`,
  state: 'OPEN',
  createdAt: '2026-01-01T00:00:00Z',
  closedAt: null,
  mergedAt: null,
  baseRefName: 'main',
  repository: { nameWithOwner: 'o/r' },
});
const pull = (number: number) => ({
  number,
  title: `Title ${number}`,
  state: 'open',
  createdAt: 1_767_225_600,
  baseRef: 'main',
  repository: { owner: 'o', repo: 'r' },
});
const about = (type: string, ...path: string[]) => ({
  type,
  path: ['repository', ...path],
});

describe('the pull requests of numbers', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());
  const ask = async (
    fields: object | null,
    errors?: unknown,
    headers: Record<string, string> = {},
  ) => {
    setup = await clientSetup(() => ({
      headers,
      body: { data: { repository: fields }, ...(errors ? { errors } : {}) },
    }));
    const answer = await setup.client.pullsByNumber(REPOSITORY, [5, 6]);
    setup.dispose();
    return answer.ok ? answer.value : answer.error;
  };

  it('come in one request, in the order asked', async () => {
    expect(await ask({ p0: node(5), p1: node(6) })).toEqual({
      pulls: [pull(5), pull(6)],
      noPulls: [],
    });
    expect(setup.server.seen).toHaveLength(1);
    const { query, variables } = JSON.parse(
      setup.server.seen[0]?.body ?? '{}',
    ) as { query: string; variables: object };
    expect(query).toContain('p0: issueOrPullRequest(number: 5)');
    expect(query).toContain('p1: issueOrPullRequest(number: 6)');
    expect(variables).toEqual({ owner: 'o', name: 'r' });
  });

  it('leave out the number of an issue', async () => {
    const issue = { __typename: 'Issue' };
    expect(await ask({ p0: issue, p1: node(6) })).toEqual({
      pulls: [pull(6)],
      noPulls: [5],
    });
    expect(await ask({ p0: issue, p1: issue })).toEqual({
      pulls: [],
      noPulls: [5, 6],
    });
  });

  it.each<[string, object, unknown]>([
    ['of nothing', { p0: null }, [about('NOT_FOUND', 'p0')]],
    ['refused', { p0: null }, [about('FORBIDDEN', 'p0')]],
    [
      'whose repository is refused',
      { p0: { ...node(5), repository: null } },
      [about('FORBIDDEN', 'p0', 'repository')],
    ],
    ['without a word on it', { p0: null }, undefined],
    ['missing', {}, undefined],
    ['of another number', { p0: node(7) }, undefined],
    ['without a needed field', { p0: { ...node(5), state: 'X' } }, undefined],
  ])('leave out one %s', async (one, fields, errors) => {
    expect(await ask({ ...fields, p1: node(6) }, errors)).toEqual({
      pulls: [pull(6)],
      // Only of this one GitHub says that there is nothing.
      noPulls: one === 'of nothing' ? [5] : [],
    });
  });

  it('are kept beside one that GitHub failed on', async () => {
    for (const type of ['INTERNAL', undefined]) {
      const errors = [{ ...about('', 'p0'), type }];
      expect(await ask({ p0: null, p1: node(6) }, errors)).toEqual({
        pulls: [pull(6)],
        noPulls: [],
      });
    }
  });

  it.each<[number, Record<string, string>, object]>([
    [403, {}, { kind: 'auth-required' }],
    [429, { 'retry-after': '9' }, { kind: 'rate-limited', retryAfter: 9 }],
    [502, {}, { kind: 'failed', reason: 'status-502' }],
  ])('are a failure when GitHub answers %i', async (status, headers, error) => {
    setup = await clientSetup(() => ({ status, headers, body: {} }));
    expect(await setup.client.pullsByNumber(REPOSITORY, [5])).toEqual({
      ok: false,
      error,
    });
  });

  it('are asked for without a name in the text of the query', async () => {
    setup = await clientSetup(() => ({ body: {} }));
    const named = { ...REPOSITORY, owner: 'the-owner', repo: 'the-repo' };
    await setup.client.pullsByNumber(named, [5]);
    const { query, variables } = JSON.parse(
      setup.server.seen[0]?.body ?? '{}',
    ) as { query: string; variables: object };
    expect(query).not.toMatch(/the-owner|the-repo/);
    expect(variables).toEqual({ owner: 'the-owner', name: 'the-repo' });
  });

  it('are a failure when the answer is about more than one of them', async () => {
    const auth = { kind: 'auth-required' };
    const fields = { p0: node(5), p1: node(6) };
    expect(await ask(null, [about('NOT_FOUND')])).toEqual(auth);
    expect(await ask(fields, [{ type: 'FORBIDDEN' }])).toEqual(auth);
    expect(
      await ask(fields, [about('FORBIDDEN', 'p0'), { type: 'FORBIDDEN' }]),
    ).toEqual(auth);
    expect(await ask(fields, [about('FORBIDDEN', 'owner')])).toEqual(auth);
    const broken = [about('INTERNAL', 'p0'), about('INTERNAL', 'p1')];
    expect(await ask({ p0: null, p1: null }, broken)).toEqual({
      kind: 'failed',
      reason: 'graphql-error',
    });
    expect(await ask(fields, { type: 'NOT_FOUND' })).toMatchObject({
      kind: 'failed',
    });
    expect(await ask(null)).toMatchObject({ kind: 'failed' });
    expect(
      await ask(fields, [about('RATE_LIMITED', 'p0')], { 'retry-after': '30' }),
    ).toEqual({ kind: 'rate-limited', retryAfter: 30 });
    expect(
      await ask(fields, [{ message: 'limit' }], {
        'x-ratelimit-remaining': '0',
      }),
    ).toMatchObject({ kind: 'rate-limited' });
  });

  it('are asked for by numbers only', async () => {
    setup = await clientSetup(() => ({ body: {} }));
    for (const number of [0, -1, 1.5, NaN]) {
      await expect(
        setup.client.pullsByNumber(REPOSITORY, [5, number]),
      ).rejects.toThrow(TypeError);
    }
    expect(setup.server.seen).toEqual([]);
  });
});
