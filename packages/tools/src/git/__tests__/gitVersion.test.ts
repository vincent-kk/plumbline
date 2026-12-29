// filid:contract AC-git-version
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createGitRunner } from '../lib/runner/createGitRunner';
import { gitCan } from '../lib/version/gitCan';
import { meetsMinimumVersion } from '../lib/version/meetsMinimumVersion';
import { parseGitVersion } from '../lib/version/parseGitVersion';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';

describe('git version', () => {
  it.each([
    ['git version 2.56.1', { major: 2, minor: 56, patch: 1 }],
    ['git version 2.39.5 (Apple Git-154)', { major: 2, minor: 39, patch: 5 }],
    ['git version 3.0', { major: 3, minor: 0, patch: 0 }],
    ['not git', undefined],
  ])('parses %j', (output, expected) => {
    expect(parseGitVersion(output)).toEqual(expected);
  });

  it.each([
    [{ major: 2, minor: 50, patch: 0 }, true],
    [{ major: 2, minor: 49, patch: 9 }, false],
    [{ major: 2, minor: 50, patch: 1 }, true],
    [{ major: 2, minor: 54, patch: 0 }, true],
    [{ major: 3, minor: 0, patch: 0 }, true],
    [{ major: 1, minor: 99, patch: 99 }, false],
  ])('compares %j with the minimum 2.50.0', (version, expected) => {
    expect(meetsMinimumVersion(version)).toBe(expected);
  });

  it.each([
    ['2.50.0', false],
    ['2.55.9', false],
    ['2.56.0', true],
    ['3.0.0', true],
  ])('knows whether git %s keeps a name for each side', async (value, can) => {
    const version = async () => ({ ok: true, value }) as const;
    expect(await gitCan({ version }, 'followsEachSide')).toBe(can);
  });

  it('takes a git of unknown version for one that can', async () => {
    const error = { kind: 'git-missing' } as const;
    const version = async () => ({ ok: false, error }) as const;
    expect(await gitCan({ version }, 'followsEachSide')).toBe(true);
  });

  it('reads the installed git through the pinned invocation', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
    });
    const result = await runner.version();
    expect(result.ok && /^\d+\.\d+\.\d+$/.test(result.value)).toBe(true);
  });

  it('asks the git on the search path again only after that file changes', async () => {
    const scripts = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-git-'));
    try {
      const asked = path.join(scripts, 'asked');
      const write = (version: string) =>
        installProgram(
          path.join(scripts, 'git'),
          `fs.appendFileSync(${JSON.stringify(asked)}, 'x\\n'); console.log('git version ${version}');`,
        );
      write('2.56.1');
      const runner = createGitRunner({
        environment: isolatedEnvironment({
          PATH: `${scripts}${path.delimiter}${process.env.PATH ?? ''}`,
        }),
        processorCount: 1,
      });
      expect(await runner.version()).toEqual({ ok: true, value: '2.56.1' });
      expect(await runner.version()).toEqual({ ok: true, value: '2.56.1' });
      expect(fs.readFileSync(asked, 'utf8').split('\n')).toHaveLength(2);
      const fake = write('2.57.10');
      fs.utimesSync(fake, new Date(), new Date(Date.now() + 5000));
      expect(await runner.version()).toEqual({ ok: true, value: '2.57.10' });
      expect(fs.readFileSync(asked, 'utf8').split('\n')).toHaveLength(3);
    } finally {
      fs.rmSync(scripts, { recursive: true, force: true });
    }
  });
});
