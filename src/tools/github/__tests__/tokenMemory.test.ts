// filid:contract AC-github-token-memory
import { afterEach, describe, expect, it } from 'vitest';
import { createTokenMemory } from '../lib/auth/createTokenMemory';
import type { ApiHost, BuiltInSignIn, SessionDialog } from '../types/auth';
import { fakeGh, type FakeGhBehavior } from './helpers/fakeGh';

const API: ApiHost = { host: 'github.com', kind: 'github' };

describe('tokens in memory', () => {
  let gh: ReturnType<typeof fakeGh> | undefined;
  afterEach(() => gh?.dispose());

  /** A memory over a fake `gh` and a VS Code sign-in that has `session`, if any. */
  const setup = (
    behavior: FakeGhBehavior | undefined,
    session?: string,
    account?: string,
  ) => {
    const fake = fakeGh(behavior);
    gh = fake;
    if (behavior !== undefined) {
      fake.onPath();
    }
    const asked: SessionDialog[] = [];
    const state = { session, account };
    const builtIn: BuiltInSignIn = {
      readSession: async (_provider, dialog) => {
        asked.push(dialog);
        return state.session === undefined
          ? undefined
          : { accessToken: state.session, accountLabel: 'ann' };
      },
      enterpriseServers: () => [],
    };
    const memory = createTokenMemory(
      fake.options(),
      builtIn,
      () => state.account,
    );
    return { memory, asked, state, starts: () => fake.calls().length };
  };
  const COUNTED = { tokens: { 'github.com': 'token-$count' } };

  it('starts gh once for many reads, and tells the source', async () => {
    const { memory, asked, starts } = setup(COUNTED, 'session');
    expect(memory.sourceOf(API)).toBeUndefined();
    const reads = await Promise.all([1, 2, 3].map(() => memory.read(API)));
    expect(reads).toEqual(Array(3).fill({ token: 'token-1', source: 'gh' }));
    await memory.read(API);
    expect(memory.sourceOf(API)).toBe('gh');
    expect([starts(), asked]).toEqual([1, []]);
  });

  it.each([
    ['gh is missing', undefined],
    ['gh is not signed in to the host', {}],
  ])(
    'falls through to a silent VS Code session when %s',
    async (_, behavior) => {
      const { memory, asked } = setup(behavior, 'session');
      expect(await memory.read(API)).toEqual({
        token: 'session',
        source: 'vscode',
      });
      expect(asked).toEqual(['never']);
    },
  );

  it('remembers that there is no token until it is told to forget', async () => {
    const { memory, state, starts } = setup({});
    expect(await memory.read(API)).toBeUndefined();
    expect(await memory.read(API)).toBeUndefined();
    expect(starts()).toBe(1);
    state.session = 'session';
    memory.forget();
    expect((await memory.read(API))?.token).toBe('session');
  });

  it('reads a missing token again after a sign-in elsewhere', async () => {
    const { memory, state } = setup({});
    expect(await memory.read(API)).toBeUndefined();
    state.session = 'another';
    memory.sessionsChanged();
    expect((await memory.read(API))?.token).toBe('another');
  });

  it('asks VS Code again after a sign-in that came while it was asked', async () => {
    gh = fakeGh(undefined);
    const answers: ((token?: string) => void)[] = [];
    const builtIn: BuiltInSignIn = {
      readSession: () =>
        new Promise((done) =>
          answers.push((accessToken) =>
            done(
              accessToken ? { accessToken, accountLabel: 'ann' } : undefined,
            ),
          ),
        ),
      enterpriseServers: () => [],
    };
    const memory = createTokenMemory(gh.options(), builtIn, () => undefined);
    const before = memory.read(API);
    await expect.poll(() => answers.length).toBe(1);
    memory.sessionsChanged();
    const after = memory.read(API);
    await expect.poll(() => answers.length).toBe(2);
    answers[1]?.('another');
    answers[0]?.();
    expect([(await after)?.token, await before]).toEqual([
      'another',
      undefined,
    ]);
    expect((await memory.read(API))?.token).toBe('another');
  });

  it('looks only for missing tokens again when it is told to', async () => {
    const { memory, starts } = setup(COUNTED);
    await memory.read(API);
    memory.retryMissing();
    expect((await memory.read(API))?.token).toBe('token-1');
    expect(starts()).toBe(1);
  });

  it('never falls back from an account the user named', async () => {
    const { memory, asked } = setup({}, 'session', 'work');
    expect(await memory.read(API)).toBeUndefined();
    expect(await memory.signIn(API)).toBeUndefined();
    expect(asked).toEqual([]);
  });

  it('keeps the tokens of two accounts of one host apart', async () => {
    const { memory, state } = setup(COUNTED);
    expect((await memory.read(API))?.token).toBe('token-1');
    state.account = 'work';
    expect((await memory.read(API))?.token).toBe('token-2');
    state.account = undefined;
    expect((await memory.read(API))?.token).toBe('token-1');
  });

  it('reads a rejected token again once for all the requests it failed', async () => {
    const { memory, starts } = setup(COUNTED);
    await memory.read(API);
    const renewed = await Promise.all(
      [1, 2, 3].map(() => memory.renew(API, 'token-1')),
    );
    expect(renewed.map((found) => found?.token)).toEqual(
      Array(3).fill('token-2'),
    );
    expect((await memory.renew(API, 'token-1'))?.token).toBe('token-2');
    expect(starts()).toBe(2);
  });

  it('has no token after gh gave the rejected one again', async () => {
    const { memory, starts } = setup({ tokens: { 'github.com': 'same' } });
    await memory.read(API);
    expect(await memory.renew(API, 'same')).toBeUndefined();
    expect(await memory.read(API)).toBeUndefined();
    expect(memory.sourceOf(API)).toBeUndefined();
    expect(starts()).toBe(2);
  });

  it('takes the session of a sign-in, and keeps the token when the dialog is closed', async () => {
    const { memory, state, asked } = setup(COUNTED);
    await memory.read(API);
    expect(await memory.signIn(API)).toBeUndefined();
    expect((await memory.read(API))?.token).toBe('token-1');
    state.session = 'session';
    expect((await memory.signIn(API))?.token).toBe('session');
    expect(await memory.read(API)).toEqual({
      token: 'session',
      source: 'vscode',
    });
    expect(memory.sourceOf(API)).toBe('vscode');
    expect(asked).toEqual(['if-needed', 'if-needed']);
  });

  it('shows no token when it is printed or serialized', async () => {
    const { memory } = setup(COUNTED);
    await memory.read(API);
    expect(JSON.stringify(memory)).toBe('{}');
  });

  it('gives a session to no account named while the dialog was open', async () => {
    const { memory, state } = setup({}, 'session');
    const signingIn = memory.signIn(API);
    state.account = 'work';
    expect(await signingIn).toBeUndefined();
    expect(await memory.read(API)).toBeUndefined();
  });

  it('keeps two accounts apart when one replaces the other during a renewal', async () => {
    const { memory, state } = setup(COUNTED, undefined, 'a');
    const renewed = memory.renew(API, 'token-1');
    state.account = 'b';
    expect((await renewed)?.token).toBe('token-2');
    state.account = 'a';
    expect((await memory.read(API))?.token).toBe('token-1');
  });

  it('takes a sign-in that fails in any way for no token', async () => {
    const fake = fakeGh({});
    gh = fake;
    const throwing: BuiltInSignIn = {
      readSession: () => {
        throw new Error('at once');
      },
      enterpriseServers: () => {
        throw new Error('at once');
      },
    };
    const memory = createTokenMemory(fake.options(), throwing, () => undefined);
    expect(await memory.read(API)).toBeUndefined();
    const enterprise: ApiHost = { host: 'a.example', kind: 'enterprise' };
    expect(await memory.read(enterprise)).toBeUndefined();
  });
});
