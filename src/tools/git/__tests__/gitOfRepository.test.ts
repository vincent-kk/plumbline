// filid:contract AC-git-not-of-repository
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startGit } from '../lib/process/startGit';
import { createGitRunner } from '../lib/runner/createGitRunner';

describe('a program named git in the folder that is asked about', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'of-repository-'));
    fs.mkdirSync(path.join(folder, 'search'));
    // A program that runs, so that a start of it would be seen.
    for (const name of ['git', 'git.exe']) {
      const file = path.join(folder, name);
      fs.copyFileSync(process.execPath, file, fs.constants.COPYFILE_FICLONE);
      fs.chmodSync(file, 0o755);
    }
  });
  afterEach(() =>
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }),
  );

  it('is not started when the search path has none, which is told as a missing git', async () => {
    const environment = { PATH: path.join(folder, 'search') };
    const runner = createGitRunner({ environment, processorCount: 1 });
    expect(await runner.run({ root: folder }, ['rev-parse', 'HEAD'])).toEqual({
      ok: false,
      error: { kind: 'git-missing' },
    });
  });

  it('nor is a missing folder told as a missing git', async () => {
    const { ended } = startGit({
      ...{ gitPath: 'git', argv: ['version'], cwd: path.join(folder, 'none') },
      env: { PATH: path.join(folder, 'search') },
    });
    expect(await ended).toMatchObject({
      ...{ spawnErrorCode: 'ENOENT', cwdMissing: true },
    });
  });
});
