// filid:contract AC-github-gh-token
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { installedPath } from '#tools/__tests__/helpers/installedPath';
import { readGhToken } from '../lib/gh/readGhToken';
import { fakeGh } from './helpers/fakeGh';

const HOST = 'github.com';

describe('the token of gh', () => {
  let gh: ReturnType<typeof fakeGh>;
  afterEach(() => gh.dispose());

  it('asks for the host, without a shell, outside any repository', async () => {
    gh = fakeGh({ tokens: { [HOST]: 'gh-token' } });
    gh.onPath();
    let starts = 0;
    const options = gh.options({ onStart: () => (starts += 1) });
    expect(await readGhToken(options, HOST, undefined)).toBe('gh-token');
    expect(gh.calls()).toMatchObject([
      {
        cwd: path.parse(process.cwd()).root,
        args: 'auth token --hostname github.com',
      },
    ]);
    expect(starts).toBe(1);
  });

  it('asks for a named account as one argument', async () => {
    gh = fakeGh({ tokens: { [HOST]: 'gh-token' } });
    gh.onPath();
    await readGhToken(gh.options(), HOST, 'a b; $(id)');
    expect(gh.calls()[0]?.args).toBe(
      'auth token --hostname github.com --user a b; $(id)',
    );
  });

  it('passes none of the four token variables', async () => {
    gh = fakeGh({ tokens: { [HOST]: 'gh-token' } });
    gh.onPath();
    const { environment } = gh.options();
    const planted = Object.fromEntries(
      [
        'GH_TOKEN',
        'GITHUB_TOKEN',
        'GH_ENTERPRISE_TOKEN',
        'GITHUB_ENTERPRISE_TOKEN',
      ].map((name) => [name, `planted-${name}`]),
    );
    await readGhToken(
      gh.options({
        environment: {
          ...environment,
          ...planted,
          KEPT: 'yes',
          GH_TELEMETRY: '1',
        },
      }),
      HOST,
      undefined,
    );
    expect(gh.environment()).toContain('KEPT=yes');
    // What it does for Plumbline is no use of it by the user.
    expect(gh.environment()).toContain('GH_TELEMETRY=false');
    expect(gh.environment().join('\n')).not.toContain('planted');
  });

  it('looks on PATH, then at the fixed paths, then at an absolute GH_PATH', async () => {
    gh = fakeGh({ tokens: { [HOST]: 'gh-token' } });
    const [atFixed, atNamed] = ['fixed/gh', 'named/gh'].map((place) =>
      path.join(gh.folder, place),
    ) as [string, string];
    const [fixed, named] = [installedPath(atFixed), installedPath(atNamed)];
    const { environment } = gh.options();
    const options = gh.options({
      environment: { ...environment, GH_PATH: named },
      fixedPaths: [path.join(gh.folder, 'missing/gh'), fixed],
    });
    expect(await readGhToken(options, HOST, undefined)).toBeUndefined();
    for (const install of [
      () => gh.install(atNamed),
      () => gh.install(atFixed),
      () => gh.onPath(),
    ]) {
      const file = install();
      expect(await readGhToken(options, HOST, undefined)).toBe('gh-token');
      expect(gh.calls().at(-1)?.file).toBe(file);
    }
    const nowhere = path.join(gh.folder, 'missing');
    const relative = { ...environment, PATH: nowhere, GH_PATH: 'gh' };
    expect(
      await readGhToken(gh.options({ environment: relative }), HOST, undefined),
    ).toBeUndefined();
  });

  it('takes a gh that ran and failed as the answer, and asks no other gh', async () => {
    gh = fakeGh({ tokens: { [HOST]: 'gh-token' }, exitCode: 4 });
    gh.onPath();
    const fixed = gh.install(path.join(gh.folder, 'fixed/gh'));
    expect(
      await readGhToken(gh.options({ fixedPaths: [fixed] }), HOST, undefined),
    ).toBeUndefined();
    expect(gh.calls()).toHaveLength(1);
  });

  it('gives no token for an empty output', async () => {
    gh = fakeGh({ tokens: { [HOST]: '' } });
    gh.onPath();
    expect(await readGhToken(gh.options(), HOST, undefined)).toBeUndefined();
  });

  it('gives no token for an account no process can receive', async () => {
    gh = fakeGh({ tokens: { [HOST]: 'gh-token' } });
    gh.onPath();
    expect(await readGhToken(gh.options(), HOST, 'a\0b')).toBeUndefined();
    expect(gh.calls()).toEqual([]);
  });
});
