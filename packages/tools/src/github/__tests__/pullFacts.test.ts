// filid:contract AC-github-pull-facts
import { afterEach, describe, expect, it } from 'vitest';
import type { OpenedPull } from '../types/openedPull';
import { clientSetup, commit, REPOSITORY } from './helpers/clientSetup';

const PULL = {
  number: 7,
  title: 'Title',
  state: 'OPEN',
  baseRefName: 'main:refs/heads/evil',
  baseRefOid: commit('b'),
  headRefOid: commit('a'),
  mergeCommit: null,
  changedFiles: 3,
  additions: 20,
  deletions: 0,
};
/** What an answer has beside the facts. */
const REST = {
  ...{ id: 'x', bodyHTML: '', viewerDidAuthor: false, headRefName: 'work' },
  ...{ isCrossRepository: false, headRef: null },
  ...{ updatedAt: '2026-01-02T03:04:05Z', all: { totalCount: 1 } },
  files: { nodes: [], pageInfo: { hasNextPage: false } },
  reviewThreads: { nodes: [], pageInfo: { hasNextPage: false } },
};
const FACTS = {
  number: 7,
  title: 'Title',
  state: 'open',
  base: { name: 'main:refs/heads/evil', commit: commit('b') },
  head: commit('a'),
  files: 3,
  additions: 20,
  deletions: 0,
};
const answer = (pullRequest: unknown, errors?: unknown) => ({
  body: {
    data: { viewer: { login: 'me' }, repository: { pullRequest } },
    errors,
  },
});
const MALFORMED = {
  ok: false,
  error: { kind: 'failed', reason: 'malformed' },
};

/** What reviewers and checks say in an answer. */
const reviewIn = ({ checks, decision }: Partial<OpenedPull> = {}) => ({
  ...(decision && { decision }),
  ...(checks && { checks }),
});

describe('one pull request', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());
  const factsOf = async (pull: object | null | undefined, errors?: unknown) => {
    const whole = pull && { ...REST, ...pull };
    setup = await clientSetup(() => answer(whole, errors));
    const opened = await setup.client.openedPull(REPOSITORY, 7);
    return opened.ok ? { ok: true, value: opened.value?.facts } : opened;
  };

  it('has its facts, asked by its number', async () => {
    expect(await factsOf(PULL)).toEqual({ ok: true, value: FACTS });
    const { query, variables } = JSON.parse(
      setup.server.seen[0]?.body ?? '{}',
    ) as { query: string; variables: object };
    expect(query).toContain('$number: Int!');
    expect(variables).toEqual({ owner: 'o', name: 'r', number: 7 });
  });

  it('names the commit that merged it, when there is one', async () => {
    const merged = { ...PULL, state: 'MERGED' };
    expect(
      await factsOf({ ...merged, mergeCommit: { oid: commit('c') } }),
    ).toEqual({
      ok: true,
      value: { ...FACTS, state: 'merged', merge: commit('c') },
    });
    setup.dispose();
    expect(await factsOf(merged)).toEqual({
      ok: true,
      value: { ...FACTS, state: 'merged' },
    });
    setup.dispose();
    const title = 'x'.repeat(300);
    expect(await factsOf({ ...PULL, title, state: 'CLOSED' })).toMatchObject({
      value: { state: 'closed', title: title.slice(0, 256) },
    });
  });

  it('that does not exist is told from a repository the token may not see', async () => {
    const missing = (...path: string[]) => [{ type: 'NOT_FOUND', path }];
    expect(await factsOf(null, missing('repository', 'pullRequest'))).toEqual({
      ok: true,
      value: undefined,
    });
    setup.dispose();
    const refused = { ok: false, error: { kind: 'auth-required' } };
    setup = await clientSetup(() => ({
      body: { data: { repository: null }, errors: missing('repository') },
    }));
    expect(await setup.client.openedPull(REPOSITORY, 7)).toEqual(refused);
    setup.dispose();
    expect(
      await factsOf(null, [
        ...missing('repository', 'pullRequest'),
        { type: 'FORBIDDEN', path: ['repository', 'pullRequest'] },
      ]),
    ).toEqual(refused);
    setup.dispose();
    expect(await factsOf(null, { type: 'NOT_FOUND' })).toEqual({
      ok: false,
      error: { kind: 'failed', reason: 'graphql-error' },
    });
    setup.dispose();
    expect(await factsOf(undefined)).toEqual(MALFORMED);
  });

  it('is a failure when a field is not what it should be', async () => {
    for (const wrong of [
      { number: 8 },
      { title: null },
      { state: 'DRAFT' },
      { baseRefName: 7 },
      { baseRefOid: 'main' },
      { baseRefOid: `${commit('b')}:x` },
      { headRefOid: '--output=x' },
      { headRefOid: commit('A') },
      { mergeCommit: { oid: 'x' } },
      { changedFiles: -1 },
      { additions: 1.5 },
      { deletions: '3' },
    ]) {
      expect(
        await factsOf({ ...PULL, ...wrong }),
        JSON.stringify(wrong),
      ).toEqual(MALFORMED);
      setup.dispose();
    }
  });

  it('tells what reviewers and checks say, or that there is nothing', async () => {
    const reviewOf = async (reviewDecision: unknown, state?: unknown) => {
      setup = await clientSetup(() =>
        answer({
          ...{ ...PULL, ...REST, reviewDecision },
          commits: {
            nodes: [
              { commit: { statusCheckRollup: state ? { state } : null } },
            ],
          },
        }),
      );
      const said = await setup.client.openedPull(REPOSITORY, 7);
      setup.dispose();
      return said.ok ? reviewIn(said.value) : said.error;
    };
    expect(await reviewOf('APPROVED', 'SUCCESS')).toEqual({
      decision: 'approved',
      checks: 'passed',
    });
    expect(await reviewOf('CHANGES_REQUESTED', 'FAILURE')).toEqual({
      decision: 'changes-requested',
      checks: 'failed',
    });
    expect(await reviewOf('REVIEW_REQUIRED', 'ERROR')).toEqual({
      decision: 'review-required',
      checks: 'failed',
    });
    expect(await reviewOf(null, 'PENDING')).toEqual({ checks: 'pending' });
    expect(await reviewOf(null, 'EXPECTED')).toEqual({ checks: 'pending' });
    expect(await reviewOf(null)).toEqual({});
    expect(await reviewOf('NEW_WORD', 'NEW_WORD')).toEqual({});
  });

  it('keeps the word of the reviewers when only the checks are refused', async () => {
    const rollup = ['repository', 'pullRequest', 'commits', 'nodes', 0];
    const refused = (path: unknown, type = 'FORBIDDEN') => ({ type, path });
    const pull = {
      ...{ ...PULL, ...REST, reviewDecision: 'APPROVED' },
      commits: { nodes: [null] },
    };
    const reviewOf = async (...errors: unknown[]) => {
      setup = await clientSetup(() => answer(pull, errors));
      const said = await setup.client.openedPull(REPOSITORY, 7);
      setup.dispose();
      return said.ok ? reviewIn(said.value) : said.error.kind;
    };
    const kept = { decision: 'approved', checks: 'unknown' };
    expect(await reviewOf(refused(rollup))).toEqual(kept);
    expect(
      await reviewOf(refused(rollup, 'INSUFFICIENT_SCOPES'), refused(rollup)),
    ).toEqual(kept);
    const decision = ['repository', 'pullRequest', 'reviewDecision'];
    expect(await reviewOf(refused(rollup), refused(decision))).toBe(
      'auth-required',
    );
    expect(await reviewOf(refused(rollup.slice(0, 2)))).toBe('auth-required');
    expect(await reviewOf(refused(rollup, 'RATE_LIMITED'))).toBe(
      'rate-limited',
    );
    expect(await reviewOf(refused(rollup, 'INTERNAL'))).toBe('failed');
  });

  it('is asked for by a number only', async () => {
    setup = await clientSetup(() => answer(PULL));
    for (const number of [0, -1, 1.5, NaN]) {
      await expect(setup.client.openedPull(REPOSITORY, number)).rejects.toThrow(
        TypeError,
      );
    }
    expect(setup.server.seen).toEqual([]);
  });
});
