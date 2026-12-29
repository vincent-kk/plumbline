// filid:contract AC-github-sessions
import { afterEach, describe, expect, it } from 'vitest';
import { createTokenMemory } from '../lib/auth/createTokenMemory';
import type { ApiHost, SessionDialog } from '../types/auth';
import { fakeGh, type FakeGhBehavior } from './helpers/fakeGh';

const API: ApiHost = { host: 'github.com', kind: 'github' };

describe('a session of VS Code', () => {
  let gh: ReturnType<typeof fakeGh> | undefined;
  afterEach(() => gh?.dispose());

  /** VS Code gives an existing session without a dialog, unless a new one is demanded. */
  const setup = (
    behavior: FakeGhBehavior,
    session?: string,
    isLate = false,
  ) => {
    gh = fakeGh(behavior);
    if (!isLate) {
      gh.onPath();
    }
    const state = {
      session,
      asked: [] as SessionDialog[],
      isClosed: false,
    };
    const memory = createTokenMemory(
      gh.options(),
      {
        enterpriseServers: () => [],
        readSession: async (_, dialog) => {
          state.asked.push(dialog);
          const isShown =
            dialog === 'always' ||
            (dialog === 'if-needed' && state.session === undefined);
          if (isShown && state.isClosed) {
            throw new Error('closed');
          }
          state.session = isShown ? 'fresh' : state.session;
          return state.session === undefined
            ? undefined
            : { accessToken: state.session, accountLabel: 'ann' };
        },
      },
      () => undefined,
    );
    return { memory, state };
  };
  const SPENT = { tokens: { 'github.com': 'spent' } };

  it('that ended is used no more, and another one takes its place', async () => {
    const { memory, state } = setup({}, 'old');
    expect((await memory.read(API))?.token).toBe('old');
    state.session = 'other';
    memory.sessionsChanged();
    expect((await memory.read(API))?.token).toBe('other');
    state.session = undefined;
    memory.sessionsChanged();
    expect(await memory.read(API)).toBeUndefined();
    expect(memory.sourceOf(API)).toBeUndefined();
  });

  it('that ended gives way to gh', async () => {
    const { memory, state } = setup(SPENT, 'old', true);
    await memory.read(API);
    state.session = undefined;
    gh?.onPath();
    memory.sessionsChanged();
    expect(await memory.read(API)).toEqual({ token: 'spent', source: 'gh' });
  });

  it('changes nothing of a token of gh', async () => {
    const { memory, state } = setup(SPENT, 'session');
    await memory.read(API);
    memory.sessionsChanged();
    expect((await memory.read(API))?.token).toBe('spent');
    expect(state.asked).toEqual([]);
  });

  it('stays in place of a token of gh that was refused', async () => {
    const { memory } = setup(SPENT);
    await memory.read(API);
    expect(await memory.renew(API, 'spent')).toBeUndefined();
    expect((await memory.signIn(API))?.token).toBe('fresh');
    memory.sessionsChanged();
    expect((await memory.read(API))?.token).toBe('fresh');
  });

  it.each(['another change', 'a lookup by the user'])(
    'stays in place of a refused token of gh at %s before VS Code answers',
    async (second) => {
      const { memory } = setup(SPENT);
      await memory.read(API);
      await memory.renew(API, 'spent');
      await memory.signIn(API);
      memory.sessionsChanged();
      if (second === 'another change') {
        memory.sessionsChanged();
      } else {
        memory.retryMissing();
      }
      expect((await memory.read(API))?.token).toBe('fresh');
    },
  );

  it('that ended is not taken for one after two changes in a row', async () => {
    const { memory, state } = setup({}, 'old');
    await memory.read(API);
    state.session = undefined;
    memory.sessionsChanged();
    memory.sessionsChanged();
    expect(await memory.read(API)).toBeUndefined();
    expect(memory.sourceOf(API)).toBeUndefined();
    state.session = 'later';
    memory.retryMissing();
    expect((await memory.read(API))?.token).toBe('later');
  });

  it('that comes after everything was forgotten names no source', async () => {
    const { memory } = setup({}, 'old');
    const first = memory.read(API);
    memory.forget();
    expect((await first)?.token).toBe('old');
    expect(memory.sourceOf(API)).toBeUndefined();
  });

  it('that the host refused is replaced by the sign-in command', async () => {
    const { memory, state } = setup({}, 'revoked');
    await memory.read(API);
    expect(await memory.renew(API, 'revoked')).toBeUndefined();
    state.isClosed = true;
    expect(await memory.signIn(API)).toBeUndefined();
    state.isClosed = false;
    expect((await memory.signIn(API))?.token).toBe('fresh');
    expect(state.asked.at(-1)).toBe('always');
  });

  it('that replaced a refused one and was refused too is replaced as well', async () => {
    const { memory, state } = setup({}, 'first');
    await memory.read(API);
    state.session = 'second';
    expect((await memory.renew(API, 'first'))?.token).toBe('second');
    await memory.drop(API, 'second');
    expect((await memory.signIn(API))?.token).toBe('fresh');
  });

  it('that works is given by the sign-in command without a dialog', async () => {
    const { memory, state } = setup({}, 'working');
    await memory.read(API);
    expect((await memory.signIn(API))?.token).toBe('working');
    expect(state.asked).toEqual(['never', 'if-needed']);
  });
});
