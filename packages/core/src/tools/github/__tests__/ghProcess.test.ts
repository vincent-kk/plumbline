// filid:contract AC-github-gh-process
import * as childProcess from 'node:child_process';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readGhToken } from '../lib/gh/readGhToken';
import { fakeGh } from './helpers/fakeGh';

vi.mock('node:child_process', async (load) => {
  const actual = await load<typeof childProcess>();
  return { ...actual, spawn: vi.fn(actual.spawn) };
});

const HOST = 'github.com';
const TOKENS = { tokens: { [HOST]: 'gh-token' } };

describe('the process of gh', () => {
  let gh: ReturnType<typeof fakeGh>;
  afterEach(() => gh.dispose());

  it('discards standard error and has neither a time limit nor a signal', async () => {
    gh = fakeGh(TOKENS);
    gh.onPath();
    const options = gh.options();
    await readGhToken(options, HOST, undefined);
    expect(vi.mocked(childProcess.spawn).mock.calls.at(-1)?.[2]).toEqual({
      cwd: path.parse(process.cwd()).root,
      env: { ...options.environment, GH_TELEMETRY: 'false' },
      ...{ detached: false, shell: false, windowsHide: true },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  });

  it('drops the token variables in any case', async () => {
    gh = fakeGh(TOKENS);
    gh.onPath();
    const { environment } = gh.options();
    const planted = { gh_token: 'planted-1', Github_Token: 'planted-2' };
    await readGhToken(
      gh.options({ environment: { ...environment, ...planted } }),
      HOST,
      undefined,
    );
    expect(gh.environment().join('\n')).not.toContain('planted');
  });

  it('ignores a relative GH_PATH that would lead to a program', async () => {
    gh = fakeGh(TOKENS);
    const named = gh.install(path.join(gh.folder, 'named/gh'));
    const relative = path.relative(path.parse(named).root, named);
    const environment = { ...gh.options().environment, GH_PATH: relative };
    expect(
      await readGhToken(gh.options({ environment }), HOST, undefined),
    ).toBeUndefined();
    expect(gh.calls()).toEqual([]);
  });

  it('is counted when it starts, and a path that cannot start is not', async () => {
    gh = fakeGh({ ...TOKENS, isHeld: true });
    const fixed = gh.install(path.join(gh.folder, 'fixed/gh'));
    const onStart = vi.fn();
    const read = readGhToken(
      gh.options({ fixedPaths: [fixed], onStart }),
      HOST,
      undefined,
    );
    await expect.poll(() => onStart.mock.calls.length).toBe(1);
    gh.release();
    expect(await read).toBe('gh-token');
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
