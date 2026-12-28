// filid:contract AC-github-gh-wait
import { afterEach, describe, expect, it } from 'vitest';
import { createTokenMemory } from '../lib/auth/createTokenMemory';
import { fakeGh } from './helpers/fakeGh';

const API = { host: 'github.com', kind: 'github' } as const;

/** How many processes and pipes are open here, by which a `gh` is known to have ended. */
const openHere = () =>
  process
    .getActiveResourcesInfo()
    .filter((one) => one === 'ProcessWrap' || one === 'PipeWrap').length;
const AT_REST = openHere();

describe('a gh that waits for the user or hangs', () => {
  let gh: ReturnType<typeof fakeGh>;
  afterEach(() => gh.dispose());

  const setup = (waitMs: number, session?: string) => {
    gh = fakeGh({ tokens: { 'github.com': 'token-$count' }, isHeld: true });
    gh.onPath();
    const options = { ...gh.options(), waitMs };
    const memory = createTokenMemory(
      options,
      {
        readSession: async () =>
          session === undefined
            ? undefined
            : { accessToken: session, accountLabel: 'ann' },
        enterpriseServers: () => [],
      },
      () => undefined,
    );
    const starts = () => gh.calls().length;
    /** Waits as long as a busy machine needs from here on. */
    const waitLong = () => void (options.waitMs = 60_000);
    return { memory, starts, waitLong };
  };

  it('is the only one, however often the user asks', async () => {
    const { memory, starts } = setup(60_000);
    const first = memory.read(API);
    memory.retryMissing();
    const second = memory.read(API);
    await expect.poll(starts).toBe(1);
    gh.release();
    expect((await first)?.token).toBe('token-1');
    expect(await second).toBe(await first);
    expect(starts()).toBe(1);
  });

  it('is waited for only for a while, and its answer is taken by a later press', async () => {
    const { memory, starts, waitLong } = setup(300);
    expect(await memory.read(API)).toBeUndefined();
    // Nobody asked for anything, so nothing is waited for.
    expect(await memory.read(API)).toBeUndefined();
    waitLong();
    memory.retryMissing();
    const pressed = memory.read(API);
    gh.release();
    expect((await pressed)?.token).toBe('token-1');
    expect(starts()).toBe(1);
  });

  it('leaves the place to another once it has ended', async () => {
    const { memory, starts, waitLong } = setup(300);
    expect(await memory.read(API)).toBeUndefined();
    gh.release();
    await expect.poll(openHere).toBe(AT_REST);
    waitLong();
    memory.retryMissing();
    expect((await memory.read(API))?.token).toBe('token-2');
    expect(starts()).toBe(2);
  });

  it('gives way to the sign-in of VS Code', async () => {
    const { memory } = setup(300, 'session');
    expect(await memory.read(API)).toEqual({
      ...{ token: 'session', source: 'vscode' },
    });
  });
});
