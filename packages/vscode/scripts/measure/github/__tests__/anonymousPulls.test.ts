// The questions without a sign-in, asked of a fake server of this machine.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fakeGithub,
  type FakeAnswer,
} from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import type { GithubRepository } from '@plumbline/core/tools/github';
import { createAnonymousPulls } from '../anonymousPulls';

const REPOSITORY: GithubRepository = {
  host: 'github.com',
  kind: 'github',
  owner: 'o',
  repo: 'r',
};
const BASE = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const LANDED = 'c'.repeat(40);
const RESET = Date.parse('2026-12-22T15:20:00Z') / 1000;

const pull = (fields: object = {}) => ({
  number: 7,
  title: 'Work',
  state: 'closed',
  merged: true,
  merge_commit_sha: LANDED,
  base: { ref: 'main', sha: BASE },
  head: { sha: HEAD },
  changed_files: 2,
  additions: 3,
  deletions: 4,
  ...fields,
});

describe('GitHub without a sign-in', () => {
  let server: Awaited<ReturnType<typeof fakeGithub>>;
  afterEach(() => server.dispose());

  const ask = async (answer: FakeAnswer) => {
    server = await fakeGithub(() => answer);
    return createAnonymousPulls(
      server.origin,
      REPOSITORY,
      new AbortController().signal,
    );
  };

  it('gives the facts of a merged pull request, and sends no token', async () => {
    const pulls = await ask({ body: pull() });
    expect(await pulls.pullFacts(7)).toEqual({
      ok: true,
      value: {
        number: 7,
        title: 'Work',
        state: 'merged',
        base: { name: 'main', commit: BASE },
        head: HEAD,
        merge: LANDED,
        files: 2,
        additions: 3,
        deletions: 4,
      },
    });
    expect(server.seen.map(({ path }) => path)).toEqual(['/repos/o/r/pulls/7']);
    expect(server.seen[0]?.headers).not.toHaveProperty('authorization');
  });

  it.each(['open', 'closed'])(
    'does not take the trial merge of one that is %s for its merge commit',
    async (state) => {
      const pulls = await ask({ body: pull({ state, merged: false }) });
      const facts = await pulls.pullFacts(7);
      expect(facts).toMatchObject({ ok: true, value: { state } });
      expect(facts.ok && facts.value).not.toHaveProperty('merge');
    },
  );

  it.each<[string, FakeAnswer, object]>([
    [
      'a limit',
      { status: 403, headers: { 'retry-after': '9' } },
      { kind: 'rate-limited', retryAfter: 9 },
    ],
    [
      'an answer of another form',
      { body: pull({ head: { sha: '--help' } }) },
      { kind: 'failed', reason: 'malformed' },
    ],
  ])('tells %s', async (_, answer, error) => {
    const pulls = await ask(answer);
    expect(await pulls.pullFacts(7)).toEqual({ ok: false, error });
  });

  it('gives the numbers of the latest open ones', async () => {
    const pulls = await ask({ body: [{ number: 9 }, { number: 8 }] });
    expect(await pulls.openNumbers(2)).toEqual([9, 8]);
    expect(server.seen[0]?.path).toBe(
      '/repos/o/r/pulls?state=open&sort=updated&direction=desc&per_page=2',
    );
  });

  it('gives the merged ones of a page of closed ones', async () => {
    const one = { number: 9, merge_commit_sha: LANDED };
    const pulls = await ask({
      body: [
        { ...one, merged_at: '2026-01-01T00:00:00Z' },
        { number: 8, merged_at: null, merge_commit_sha: null },
      ],
    });
    expect(await pulls.mergedPulls(3)).toEqual([
      { ...one, merged_at: '2026-01-01T00:00:00Z' },
    ]);
    expect(server.seen[0]?.path).toBe(
      '/repos/o/r/pulls?state=closed&sort=created&direction=desc&per_page=100&page=3',
    );
  });

  it('goes on only when enough requests are left, and says when they are', async () => {
    const core = { remaining: 12, reset: RESET };
    const pulls = await ask({ body: { resources: { core } } });
    await expect(pulls.requireLeft(12)).resolves.toBeUndefined();
    await expect(pulls.requireLeft(13)).rejects.toThrow(
      '13 requests are needed and GitHub answers 12 more without a sign-in; run this again after 2026-12-22T15:20:00.000Z',
    );
    expect(server.seen[0]?.path).toBe('/rate_limit');
  });

  it('does not go on when GitHub does not say how many are left', async () => {
    const pulls = await ask({ status: 502 });
    await expect(pulls.requireLeft(1)).rejects.toThrow('status-502');
  });
});
