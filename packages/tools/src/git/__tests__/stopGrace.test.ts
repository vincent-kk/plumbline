// filid:contract AC-git-stop-grace
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isAlive } from '#tools/__tests__/helpers/isAlive';
import { leavesBehind } from '#tools/__tests__/helpers/leavesBehind';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import { needs } from '#tools/__tests__/helpers/needs';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { createGitRunner } from '../lib/runner/createGitRunner';

/** Which process ignores the signal. */
const HOLDERS = ['git', 'its child'] as const;

describe('a cancelled call that a process holds', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-stop-'));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));
  /** Writes a git that ignores the signal, itself or in a child, until the folder is gone. */
  const start = (holder: 'git' | 'its child') => {
    const on = JSON.stringify(path.join(folder, 'on'));
    const hold = `process.on('SIGTERM', () => undefined);
      require('node:fs').writeFileSync(${on}, String(process.pid));
      setInterval(() => require('node:fs').existsSync(${on}) || process.exit(), 100);`;
    const gitPath = installProgram(
      path.join(folder, 'git'),
      `if (args.at(-1) !== 'again') { ${holder === 'git' ? hold : leavesBehind(hold)} }`,
    );
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
      maxProcesses: 1,
      gitPath,
    });
    const stop = new AbortController();
    const started = () =>
      expect.poll(() => fs.existsSync(path.join(folder, 'on'))).toBe(true);
    return { runner, stop, started };
  };

  it.each(HOLDERS)(
    'ends as cancelled and gives its place to the next: %s',
    async (holder) => {
      const { runner, stop, started } = start(holder);
      const held = runner.run({ root: folder }, ['rev-parse', 'HEAD'], {
        signal: stop.signal,
      });
      await started();
      const next = runner.run({ root: folder }, ['rev-parse', 'again']);
      stop.abort();
      // It holds until the test is over, so nothing comes after this when the call is not ended.
      expect(await held).toEqual({ ok: false, error: { kind: 'cancelled' } });
      expect((await next).ok).toBe(true);
    },
  );

  it.each(HOLDERS)(
    'ends so for a reader of its stream too: %s',
    async (holder) => {
      const { runner, stop, started } = start(holder);
      const read = async () => {
        const { signal } = stop;
        const chunks = runner.stream({ root: folder }, ['rev-parse'], {
          signal,
        });
        for await (const chunk of chunks) {
          expect(chunk).toBeUndefined();
        }
      };
      const held = expect(read()).rejects.toMatchObject({
        error: { kind: 'cancelled' },
      });
      await started();
      stop.abort();
      await held;
    },
  );

  const leavesNone = async (holder: 'git' | 'its child') => {
    const { runner, stop, started } = start(holder);
    const { signal } = stop;
    const held = runner.run({ root: folder }, ['rev-parse'], { signal });
    await started();
    const own = async () =>
      Number(fs.readFileSync(path.join(folder, 'on'), 'utf8'));
    await expect.poll(own).toBeGreaterThan(0);
    const pid = await own();
    stop.abort();
    await held;
    await expect.poll(() => isAlive(pid)).toBe(false);
  };

  it('leaves no process behind: git', () => leavesNone('git'));

  needs('processGroups').it('leaves no process behind: its child', () =>
    leavesNone('its child'),
  );
});
