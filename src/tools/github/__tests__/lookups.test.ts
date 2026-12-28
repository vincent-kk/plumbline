// filid:contract AC-github-lookups
import { afterEach, describe, expect, it } from 'vitest';
import { MAX_PAGES, PULLS_PER_PAGE } from '../constants/api';
import { apiAddresses } from '../lib/client/apiAddresses';
import {
  clientSetup,
  commit,
  REPOSITORY,
  restPull,
} from './helpers/clientSetup';

const MERGED = '2026-01-02T03:04:05Z';
const MERGED_AT = Date.UTC(2026, 0, 2, 3, 4, 5) / 1000;

/** A GraphQL pull request of `up/r`. */
const node = (number: number, state = 'MERGED') => ({
  number,
  state,
  mergedAt: state === 'MERGED' ? MERGED : null,
  baseRefName: 'develop',
  repository: { nameWithOwner: 'up/r' },
});
const connection = (nodes: unknown[], next?: string) => ({
  associatedPullRequests: {
    pageInfo: { hasNextPage: next !== undefined, endCursor: next ?? null },
    nodes,
  },
});
const graphql = (fields: Record<string, unknown>) => ({
  body: {
    data: { repository: { defaultBranchRef: { name: 'trunk' }, ...fields } },
  },
});

describe('lookups', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>> | undefined;
  afterEach(() => setup?.dispose());

  it('uses the documented API addresses of each host', () => {
    expect(apiAddresses({ host: 'github.com', kind: 'github' })).toEqual({
      rest: 'https://api.github.com',
      graphql: 'https://api.github.com/graphql',
    });
    for (const [host, rest, graphql] of [
      [
        'ghe.example:8443',
        'ghe.example:8443/api/v3',
        'ghe.example:8443/api/graphql',
      ],
      ['acme.ghe.com', 'api.acme.ghe.com', 'api.acme.ghe.com/graphql'],
      ['a.b.ghe.com', 'a.b.ghe.com/api/v3', 'a.b.ghe.com/api/graphql'],
      ['xghe.com', 'xghe.com/api/v3', 'xghe.com/api/graphql'],
      [
        'a.ghe.com.evil.example',
        'a.ghe.com.evil.example/api/v3',
        'a.ghe.com.evil.example/api/graphql',
      ],
    ] as const) {
      expect(apiAddresses({ host, kind: 'enterprise' }), host).toEqual({
        rest: `https://${rest}`,
        graphql: `https://${graphql}`,
      });
    }
  });

  it('asks for one commit with REST and gives every pull request, unselected', async () => {
    setup = await clientSetup(() => ({
      body: [
        {
          number: 7,
          state: 'closed',
          merged_at: MERGED,
          base: { ref: 'develop', repo: { full_name: 'up/r' } },
        },
        restPull(9),
        { ...restPull(8), state: 'closed' },
      ],
    }));
    const { client, server } = setup;
    expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual({
      ok: true,
      value: {
        defaultBranch: 'trunk',
        commits: [
          {
            commit: commit('a'),
            known: true,
            complete: true,
            pulls: [
              {
                number: 7,
                state: 'merged',
                mergedAt: MERGED_AT,
                baseRef: 'develop',
                repository: { owner: 'up', repo: 'r' },
              },
              {
                number: 9,
                state: 'open',
                baseRef: 'main',
                repository: { owner: 'o', repo: 'r' },
              },
              {
                number: 8,
                state: 'closed',
                baseRef: 'main',
                repository: { owner: 'o', repo: 'r' },
              },
            ],
          },
        ],
      },
    });
    expect(server.seen).toMatchObject([
      {
        method: 'GET',
        path: `/repos/o/r/commits/${commit('a')}/pulls?per_page=100&page=1`,
        headers: {
          authorization: 'Bearer token-1',
          accept: 'application/vnd.github+json',
          'x-github-api-version': '2022-11-28',
        },
      },
    ]);
  });

  it('gives the title and the times of a pull request, in the same request', async () => {
    const times = { created: '2026-01-01T00:00:00Z', closed: MERGED };
    const long = `${'🙂'.repeat(255)}ab`;
    setup = await clientSetup(({ method }) =>
      method === 'GET'
        ? {
            body: [
              {
                ...restPull(7, MERGED),
                title: '**Work** $(x)',
                created_at: times.created,
                closed_at: times.closed,
              },
              { ...restPull(8), title: 7, created_at: 'soon', closed_at: null },
            ],
          }
        : graphql({
            c0: connection([
              {
                ...node(7),
                title: long,
                createdAt: times.created,
                closedAt: times.closed,
              },
              { ...node(8, 'OPEN'), title: '', createdAt: 5, closedAt: null },
            ]),
          }),
    );
    const { client, server } = setup;
    const at = { createdAt: 1_767_225_600, closedAt: MERGED_AT };
    const pullsOf = async (asked: ReturnType<typeof client.pullsOfCommit>) => {
      const answer = await asked;
      return answer.ok ? answer.value.commits[0]?.pulls : undefined;
    };
    const rest = await pullsOf(client.pullsOfCommit(REPOSITORY, commit('a')));
    expect(rest?.[0]).toMatchObject({ title: '**Work** $(x)', ...at });
    const some = await pullsOf(
      client.pullsOfCommits(REPOSITORY, [commit('a')]),
    );
    expect(some?.[0]).toMatchObject({ title: `${'🙂'.repeat(255)}a`, ...at });
    for (const pull of [rest?.[1], some?.[1]]) {
      expect(Object.keys(pull ?? {}).sort()).toEqual(
        ['number', 'state', 'baseRef', 'repository'].sort(),
      );
    }
    expect(server.seen).toHaveLength(2);
    expect(server.seen[1]?.body).toContain('title createdAt closedAt');
  });

  it('reads the REST pages until one is not full', async () => {
    const all = Array.from({ length: 101 }, (_, n) => restPull(n + 1));
    setup = await clientSetup((_, index) => ({
      body: all.slice(index * 100, (index + 1) * 100),
    }));
    const answer = await setup.client.pullsOfCommit(REPOSITORY, commit('a'));
    expect(answer.ok && answer.value.commits[0]?.pulls).toHaveLength(101);
    expect(setup.server.seen).toHaveLength(2);
  });

  it('believes the Link header about a next page, not the size of the page', async () => {
    const full = Array.from({ length: PULLS_PER_PAGE.rest }, (_, n) =>
      restPull(n + 2),
    );
    const link = '<https://elsewhere.invalid/?page=2>; rel="next"';
    setup = await clientSetup((_, index) =>
      index === 0
        ? { headers: { link }, body: [restPull(1)] }
        : { headers: { link: '<x>; rel="prev"' }, body: full },
    );
    const answer = await setup.client.pullsOfCommit(REPOSITORY, commit('a'));
    expect(answer.ok && answer.value.commits[0]?.pulls).toHaveLength(101);
    expect(answer.ok && answer.value.commits[0]?.complete).toBe(true);
    expect(setup.server.seen.map((one) => one.path.split('&')[1])).toEqual([
      'page=1',
      'page=2',
    ]);
  });

  it('asks on after a full page whose Link header names no page', async () => {
    const full = Array.from({ length: PULLS_PER_PAGE.rest }, (_, n) =>
      restPull(n + 1),
    );
    setup = await clientSetup((_, index) => ({
      headers: { link: '</a.css>; rel="preload"' },
      body: index === 0 ? full : [restPull(101)],
    }));
    const answer = await setup.client.pullsOfCommit(REPOSITORY, commit('a'));
    expect(answer.ok && answer.value.commits[0]?.pulls).toHaveLength(101);
  });

  it('reads a tenth page, and no page after the last although it has a cursor', async () => {
    const { rest } = PULLS_PER_PAGE;
    const last = { hasNextPage: false, endCursor: 'last' };
    const associatedPullRequests = { nodes: [node(1)], pageInfo: last };
    setup = await clientSetup(({ method }, index) =>
      method === 'GET'
        ? {
            body: Array.from({ length: index < 9 ? rest : 1 }, (_, n) =>
              restPull(n + 1),
            ),
          }
        : graphql({ c0: { associatedPullRequests } }),
    );
    const { client, server } = setup;
    const ten = await client.pullsOfCommit(REPOSITORY, commit('a'));
    expect(ten.ok && ten.value.commits[0]).toMatchObject({ complete: true });
    expect(server.seen).toHaveLength(10);
    const one = await client.pullsOfCommits(REPOSITORY, [commit('a')]);
    expect(one.ok && one.value.commits[0]).toMatchObject({ complete: true });
    expect(server.seen).toHaveLength(11);
  });

  it('tells that it stopped before the last page', async () => {
    const { rest } = PULLS_PER_PAGE;
    setup = await clientSetup(({ method }) =>
      method === 'GET'
        ? { body: Array.from({ length: rest }, (_, n) => restPull(n + 1)) }
        : graphql({ c0: connection([node(1)], 'cursor') }),
    );
    const { client, server } = setup;
    for (const answer of [
      await client.pullsOfCommit(REPOSITORY, commit('a')),
      await client.pullsOfCommits(REPOSITORY, [commit('a')]),
    ]) {
      expect(answer.ok && answer.value.commits[0]).toMatchObject({
        known: true,
        complete: false,
      });
    }
    expect(server.seen).toHaveLength(2 * MAX_PAGES);
  });

  it('asks for several commits in one GraphQL request, each once', async () => {
    setup = await clientSetup(() =>
      graphql({ c0: connection([node(3)]), c1: connection([node(4, 'OPEN')]) }),
    );
    const { client, server } = setup;
    const asked = [commit('a'), commit('b'), commit('a')];
    const answer = await client.pullsOfCommits(REPOSITORY, asked);
    const pull = { baseRef: 'develop', repository: { owner: 'up', repo: 'r' } };
    expect(answer).toEqual({
      ok: true,
      value: {
        defaultBranch: 'trunk',
        commits: [
          {
            commit: commit('a'),
            known: true,
            complete: true,
            pulls: [
              { ...pull, number: 3, state: 'merged', mergedAt: MERGED_AT },
            ],
          },
          {
            commit: commit('b'),
            known: true,
            complete: true,
            pulls: [{ ...pull, number: 4, state: 'open' }],
          },
        ],
      },
    });
    expect(server.seen).toHaveLength(1);
    expect(server.seen[0]).toMatchObject({ method: 'POST', path: '/graphql' });
    const { variables } = JSON.parse(server.seen[0]?.body ?? '');
    expect(variables).toEqual({ owner: 'o', name: 'r' });
  });

  it('asks again only for the commits whose pull requests did not fit', async () => {
    setup = await clientSetup((_, index) =>
      index === 0
        ? graphql({
            c0: connection([node(1)]),
            c1: connection([node(2)], 'cursor'),
          })
        : graphql({ c0: connection([node(3)]) }),
    );
    const { client, server } = setup;
    const answer = await client.pullsOfCommits(REPOSITORY, [
      commit('a'),
      commit('b'),
    ]);
    expect(
      answer.ok &&
        answer.value.commits.map(({ pulls }) => pulls.map((p) => p.number)),
    ).toEqual([[1], [2, 3]]);
    const second = JSON.parse(server.seen[1]?.body ?? '');
    expect(second.query).toContain(commit('b'));
    expect(second.query).not.toContain(commit('a'));
    expect(second.variables).toEqual({ owner: 'o', name: 'r', c0: 'cursor' });
  });

  it('keeps names out of the text of the address and the query', async () => {
    setup = await clientSetup(({ method }) =>
      method === 'GET' ? { body: [] } : graphql({ c0: connection([]) }),
    );
    const { client, server } = setup;
    const odd = { ...REPOSITORY, owner: 'a/b?c', repo: '") { x }' };
    await client.pullsOfCommit(odd, commit('a'));
    await client.pullsOfCommits(odd, [commit('a')]);
    expect(server.seen[0]?.path).toMatch(/^\/repos\/a%2Fb%3Fc\/[^/]+\/commits/);
    expect(JSON.parse(server.seen[1]?.body ?? '').query).not.toContain('{ x }');
  });

  it.each([[404], [422]])(
    'tells a commit the repository does not have, by REST with %i',
    async (status) => {
      const body = { message: `No commit found for SHA: ${commit('a')}` };
      setup = await clientSetup(() => ({ status, body }));
      expect(await setup.client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual(
        {
          ok: true,
          value: {
            commits: [
              { commit: commit('a'), known: false, complete: true, pulls: [] },
            ],
          },
        },
      );
    },
  );

  it('tells a commit the repository does not have, by GraphQL', async () => {
    setup = await clientSetup(() => graphql({ c0: null, c1: connection([]) }));
    const answer = await setup.client.pullsOfCommits(REPOSITORY, [
      commit('a'),
      commit('b'),
    ]);
    expect(answer.ok && answer.value.commits.map((c) => c.known)).toEqual([
      false,
      true,
    ]);
  });

  it('refuses anything but a full commit id before it asks', async () => {
    setup = await clientSetup(() => ({ body: [] }));
    const { client, server } = setup;
    for (const id of ['abc', '../../user', `${commit('a')}"`]) {
      await expect(client.pullsOfCommit(REPOSITORY, id)).rejects.toThrow(
        TypeError,
      );
      await expect(client.pullsOfCommits(REPOSITORY, [id])).rejects.toThrow(
        TypeError,
      );
    }
    expect(server.seen).toEqual([]);
  });
});
