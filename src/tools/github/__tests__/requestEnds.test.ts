// filid:contract AC-github-request-ends
import { afterEach, describe, expect, it } from 'vitest';
import { QUESTION } from '../constants/questions';
import type { GithubClient, Question } from '../types/pulls';
import { clientSetup, commit, REPOSITORY } from './helpers/clientSetup';
import type { FakeAnswer } from './helpers/fakeGithub';

/** Asks each question; one that is not here is an error of its type. To write needs a good answer to another one. */
const ASKED: {
  readonly [Q in Exclude<Question, 'write'>]: (
    client: GithubClient,
  ) => Promise<{
    readonly ok: boolean;
    readonly error?: { readonly kind: string };
  }>;
} = {
  [QUESTION.pullsOfCommit]: (client) =>
    client.pullsOfCommit(REPOSITORY, commit('a')),
  [QUESTION.pullsOfCommits]: (client) =>
    client.pullsOfCommits(REPOSITORY, [commit('a')]),
  [QUESTION.pullsByNumber]: (client) => client.pullsByNumber(REPOSITORY, [1]),
  [QUESTION.openedPull]: (client) => client.openedPull(REPOSITORY, 1),
  [QUESTION.morePull]: (client) =>
    client.morePull(REPOSITORY, 1, { files: 'c' }),
  [QUESTION.pulls]: (client) =>
    client.pulls(REPOSITORY, { whose: 'all', state: 'open' }),
  [QUESTION.pullMarks]: (client) => client.pullMarks(REPOSITORY, [1]),
  [QUESTION.openWriting]: (client) => client.openWriting(REPOSITORY, 1, 'me'),
};

describe('what the log is told of a request', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>> | undefined;
  afterEach(() => setup?.dispose());

  it.each<[string, FakeAnswer, string]>([
    ['the page of a hotel', { body: '<html>Sign in</html>' }, 'failed'],
    ['nothing', { body: '' }, 'failed'],
    ['a refusal', { status: 403, body: {} }, 'auth-required'],
  ])(
    'is what became of the answer, with a good status too: %s',
    async (_, answer, kind) => {
      setup = await clientSetup(() => answer);
      const found: string[][] = [];
      for (const [question, ask] of Object.entries(ASKED)) {
        const { error } = await ask(setup.client);
        found.push([question, error?.kind ?? 'ok']);
      }
      expect(found).toEqual(Object.keys(ASKED).map((one) => [one, kind]));
      const { ends } = setup;
      expect(ends.map((end) => [end.question, end.failure])).toEqual(found);
      expect(new Set(ends.map(({ status }) => status))).toEqual(
        new Set([answer === 'never' ? undefined : (answer.status ?? 200)]),
      );
    },
  );

  it.each([
    ['RATE_LIMITED', 'rate-limited'],
    ['FORBIDDEN', 'auth-required'],
  ])(
    'is a refusal that GitHub has in a good answer: %s',
    async (type, kind) => {
      const errors = [{ type, message: 'planted' }];
      setup = await clientSetup(() => ({ body: { data: null, errors } }));
      const { client, ends } = setup;
      const answer = await ASKED[QUESTION.pulls](client);
      expect(answer).toMatchObject({ ok: false, error: { kind } });
      expect(ends).toMatchObject([{ status: 200, failure: kind }]);
      expect(JSON.stringify(ends)).not.toContain('planted');
    },
  );

  /** Its text cannot be made: neither the language nor a check of the type says so before. */
  const odd = { toString: 1 };
  const oddError = { errors: [{ type: 'NOT_FOUND', path: odd }] };
  it.each<[keyof typeof ASKED, unknown]>([
    [
      QUESTION.pullsOfCommit,
      [{ number: 1, state: 'open', merged_at: odd, base: { ref: 'a' } }],
    ],
    [QUESTION.pullsOfCommits, oddError],
    [QUESTION.pullsByNumber, oddError],
    [
      QUESTION.pulls,
      { data: { repository: { all: { nodes: [{ updatedAt: odd }] } } } },
    ],
    [QUESTION.openedPull, oddError],
    [QUESTION.pullMarks, oddError],
    [QUESTION.openWriting, oddError],
  ])(
    'is a failure too for a body that cannot be read at all: %s',
    async (question, body) => {
      setup = await clientSetup(() => ({ body }));
      const { client, ends } = setup;
      const error = { kind: 'failed', reason: 'malformed' };
      expect(await ASKED[question](client)).toEqual({ ok: false, error });
      expect(ends).toMatchObject([
        { question, status: 200, failure: 'failed' },
      ]);
    },
  );

  it('is no failure for a commit that GitHub does not have', async () => {
    const body = { message: 'No commit found for SHA' };
    setup = await clientSetup(() => ({ status: 422, body }));
    const { client, ends } = setup;
    expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toMatchObject({
      ok: true,
    });
    expect(ends).toMatchObject([{ status: 422 }]);
    expect(ends[0]).not.toHaveProperty('failure');
  });

  it('is each of two when the token was read again', async () => {
    setup = await clientSetup((_, index) =>
      index === 0 ? { status: 401, body: {} } : { body: [] },
    );
    const { client, ends } = setup;
    expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toMatchObject({
      ok: true,
    });
    expect(ends.map(({ failure, status }) => [status, failure])).toEqual([
      [401, 'auth-required'],
      [200, undefined],
    ]);
  });
});
