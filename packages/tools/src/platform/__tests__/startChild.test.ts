// filid:contract AC-platform-start
import * as os from 'node:os';
import { describe, expect, it } from 'vitest';
import { isStartable } from '../lib/process/isStartable';
import { startChild } from '../lib/process/startChild';

const ECHO = 'process.stdout.write(JSON.stringify(process.argv.slice(1)))';

/** Starts this Node, and gives what it printed. */
const run = (args: readonly string[], ownGroup = false) =>
  new Promise<string>((resolve, reject) => {
    const child = startChild(process.execPath, args, {
      ...{ cwd: os.tmpdir(), env: {}, ownGroup },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let said = '';
    child.stdout?.on('data', (text: Buffer) => (said += text.toString()));
    child.once('error', reject);
    child.once('close', () => resolve(said));
  });

describe('a started process', () => {
  it('gets its arguments as they are, since no shell reads them', async () => {
    const args = ['', 'mcp__*', '$HOME %PATH%', 'a "b" c', '& exit'];
    expect(JSON.parse(await run(['-e', ECHO, ...args]))).toEqual(args);
    expect(JSON.parse(await run(['-e', ECHO, ...args], true))).toEqual(args);
  });

  it('gets the environment that it is given and no other', async () => {
    const said = await run([
      '-e',
      'process.stdout.write(String(process.env.HOME))',
    ]);
    expect(said).toBe('undefined');
  });

  it('is told by an error when its file is not there', async () => {
    const child = startChild('/none/at-all', [], {
      ...{ cwd: os.tmpdir(), env: {}, stdio: 'ignore', ownGroup: false },
    });
    const error = await new Promise<NodeJS.ErrnoException>((done) =>
      child.once('error', done),
    );
    expect(error.code).toBe('ENOENT');
  });

  it('has a whole path on Windows, where the working folder comes before the search path', () => {
    for (const file of [
      'git',
      'git.exe',
      'C:git.exe',
      'bin/git.exe',
      '.\\git.exe',
    ]) {
      expect(isStartable(file, 'windows'), file).toBe(false);
      expect(isStartable(file, 'macos'), file).toBe(true);
    }
    expect(isStartable('C:\\Git\\cmd\\git.exe', 'windows')).toBe(true);
    expect(isStartable('C:/Git/cmd/git.exe', 'windows')).toBe(true);
  });
});
