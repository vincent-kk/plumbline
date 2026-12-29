// The comparison tool leaves nothing behind, however it ends, and lets no `GIT_*` variable of
// the user reach git. Every run here is a rehearsal: no network, no `gh` of this machine.
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { temporaryEnvironment } from '@plumbline/tools/src/__tests__/helpers/temporaryEnvironment';
import { installProgram } from '@plumbline/tools/src/__tests__/helpers/installProgram';

const RUNNER = path.join(__dirname, '../../runMeasure.mjs');
const TOOL = path.join(__dirname, '../measurePullDiffs.ts');

describe('the comparison with real pull requests', () => {
  let outside: string;
  let temporary: string;
  beforeEach(() => {
    outside = fs.mkdtempSync(path.join(os.tmpdir(), 'pull-diffs-test-'));
    temporary = path.join(outside, 'tmp');
    fs.mkdirSync(temporary);
  });
  afterEach(() => fs.rmSync(outside, { recursive: true, force: true }));

  const run = (
    step: string,
    env: Record<string, string> = {},
    ...more: string[]
  ) => {
    const child = spawn(
      process.execPath,
      [RUNNER, TOOL, '--rehearse', '--step', step, ...more],
      { env: { ...process.env, ...temporaryEnvironment(temporary), ...env } },
    );
    const said = { text: '' };
    child.stdout.on('data', (chunk) => (said.text += String(chunk)));
    child.stderr.on('data', (chunk) => (said.text += String(chunk)));
    const code = new Promise<number | null>((done) => child.on('close', done));
    return { child, said, code };
  };

  /**
   * Puts a `git` before the real one that waits for a minute, with a process of its own, instead
   * of running one subcommand. Both numbers land in a file.
   */
  const stuckGit = (subcommand: string) => {
    const bin = path.join(outside, 'bin');
    const started = path.join(outside, 'started');
    const search = process.env.PATH ?? '';
    installProgram(
      path.join(bin, 'git'),
      `const [subcommand, started, PATH] = ${JSON.stringify([subcommand, started, search])};
      const { spawn, spawnSync } = require('node:child_process');
      if (args.includes(subcommand)) {
        const waits = ['-e', 'setTimeout(() => undefined, 60_000)'];
        const { pid } = spawn(process.execPath, waits, { stdio: 'inherit' });
        fs.writeFileSync(started + '.new', process.pid + ' ' + pid);
        fs.renameSync(started + '.new', started);
      } else {
        const env = { ...process.env, PATH };
        process.exitCode = spawnSync('git', args, { env, stdio: 'inherit' }).status;
      }`,
    );
    return {
      env: { PATH: [bin, search].join(path.delimiter) },
      hasStarted: () => fs.existsSync(started),
      running: () =>
        fs
          .readFileSync(started, 'utf8')
          .trim()
          .split(' ')
          .filter((id) => {
            try {
              return process.kill(Number(id), 0);
            } catch {
              return false;
            }
          }),
    };
  };

  it('tells each step and whether ids are accepted', async () => {
    const { said, code } = run('ids');
    expect(await code).toBe(0);
    expect(said.text.trim().split('\n')).toEqual([
      'PULL_IDS step=cloning (commits only)',
      'PULL_IDS step=choosing',
      'PULL_IDS step=fetching',
      expect.stringMatching(
        /^PULL_IDS rehearsal acceptsIds=true failure=none fetchMs=\d+ tracesUnchanged=true$/,
      ),
    ]);
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  it('compares the counts, and tells one that differs', async () => {
    const { said, code } = run('diffs');
    expect(await code).toBe(0);
    expect(said.text).toMatch(/^PULL 1 open files=1 same ms=\d+$/m);
    expect(said.text).toMatch(/^PULL 2 open files=1 different=/m);
    expect(said.text).toContain(
      'PULL_DIFFS rehearsal {"same":1,"different":1,"failed":0} tracesUnchanged=true',
    );
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  it('compares them without a sign-in too', async () => {
    const { said, code } = run('diffs', {}, '--anonymous');
    expect(await code, said.text).toBe(0);
    expect(said.text).toMatch(/^PULL 1 open files=1 same ms=\d+$/m);
    expect(said.text).toMatch(/^PULL 2 open files=1 different=/m);
    expect(said.text).toContain(
      'PULL_DIFFS rehearsal {"same":1,"different":1,"failed":0} tracesUnchanged=true',
    );
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  it.each([
    ['41 pull requests', ['--open', '1', '--merged', '40'], 'at most 40'],
    ['a count that is none', ['--open', 'x'], '--open is a number'],
    ['more than are left', ['--open', '30'], 'run this again after'],
  ])('starts nothing without a sign-in for %s', async (_, more, why) => {
    const { said, code } = run('diffs', {}, '--anonymous', ...more);
    expect(await code).toBe(1);
    expect(said.text).toContain(why);
    expect(said.text).not.toContain('step=cloning');
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  it('gives git no variable of the user', async () => {
    const { said, code } = run('ids', {
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'url./nowhere/.insteadOf',
      GIT_CONFIG_VALUE_0: 'file://',
      GIT_DIR: '/nowhere',
    });
    expect(await code).toBe(0);
    expect(said.text).toContain('acceptsIds=true');
  });

  needs('signals').it.each([
    ['ids', 'clone', 'SIGINT', 130],
    ['ids', 'clone', 'SIGHUP', 129],
    ['ids', 'clone', 'SIGTERM', 143],
    ['ids', 'ls-remote', 'SIGINT', 130],
    ['ids', 'fetch', 'SIGINT', 130],
    ['diffs', 'clone', 'SIGINT', 130],
    ['diffs', 'fetch', 'SIGINT', 130],
  ] as const)(
    'ends git and removes its folders in step %s during %s at %s',
    async (step, subcommand, signal, exit) => {
      const git = stuckGit(subcommand);
      const { child, said, code } = run(step, git.env);
      await expect.poll(git.hasStarted).toBe(true);
      expect(git.running()).toHaveLength(2);
      child.kill(signal);
      expect(await code, said.text).toBe(exit);
      expect(git.running()).toEqual([]);
      expect(fs.readdirSync(temporary)).toEqual([]);
      expect(said.text).not.toMatch(/Error|exited/);
    },
  );
});
