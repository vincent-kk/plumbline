// filid:contract AC-git-execution
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GitRunError } from '../lib/runner/gitRunError';
import { createGitRunner } from '../lib/runner/createGitRunner';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';

/** What a program does that ends only when it is ended. It outlasts every test, so one that waits for its end fails. */
const HANG = 'setTimeout(() => undefined, 120_000);';

describe('createGitRunner on real git', () => {
  let repository: TestRepository;
  let scripts: string;
  beforeAll(() => {
    repository = TestRepository.create();
    repository.write('F', 'one\n');
    repository.commit('first');
    scripts = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-fake-git-'));
  });
  afterAll(() => {
    repository.dispose();
    fs.rmSync(scripts, { recursive: true, force: true });
  });
  const wt = () => ({ root: repository.root });

  it('runs in the given worktree and passes stdin', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    const head = repository.head();
    const result = await runner.run(wt(), ['cat-file', '--batch-check'], {
      stdin: Buffer.from(`${head}\n`),
    });
    expect(result.ok && Buffer.from(result.value).toString()).toBe(
      `${head} commit ${repository.text(['cat-file', '-s', head])}\n`,
    );
  });

  it('tells the run observer only the duration, exit code and error kind of each run', async () => {
    const records: unknown[] = [];
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
      onRunEnd: (record) => records.push(record),
    });
    await runner.run(wt(), ['rev-parse', 'HEAD']);
    await runner.run(wt(), ['cat-file', 'blob', 'HEAD:missing']);
    expect(records).toEqual([
      { durationMs: expect.any(Number), exitCode: 0, errorKind: undefined },
      { durationMs: expect.any(Number), exitCode: 128, errorKind: 'fatal' },
    ]);
  });

  it('reports a missing path in a full repository as fatal, also for a background call', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    const result = await runner.run(
      wt(),
      ['blame', '--porcelain', 'HEAD', '--', 'nope'],
      { background: true },
    );
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'fatal',
        code: 128,
        stderr: expect.stringContaining('no such path nope in HEAD'),
      },
    });
  });

  it('reports another non-zero exit as exit with its code', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    repository.write('F', 'changed\n');
    const changed = await runner.run(wt(), [
      'diff',
      '--quiet',
      'HEAD',
      '--',
      'F',
    ]);
    repository.write('F', 'one\n');
    const unchanged = await runner.run(wt(), [
      'diff',
      '--quiet',
      'HEAD',
      '--',
      'F',
    ]);
    expect(changed).toEqual({
      ok: false,
      error: { kind: 'exit', code: 1, stderr: '' },
    });
    expect(unchanged.ok).toBe(true);
  });

  it('reports git-missing when the executable does not exist', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
      maxProcesses: 1,
      gitPath: path.join(scripts, 'no-such-git'),
    });
    expect(await runner.run(wt(), ['rev-parse', '--git-dir'])).toEqual({
      ok: false,
      error: { kind: 'git-missing' },
    });
  });

  it('returns spawn-failed for a working folder that is a file or missing, and keeps its slot free', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
      maxProcesses: 1,
    });
    const file = path.join(scripts, 'not-a-folder');
    fs.writeFileSync(file, 'x');
    expect(
      await runner.run({ root: file }, ['rev-parse', '--git-dir']),
    ).toEqual({
      ok: false,
      error: { kind: 'spawn-failed', code: 'ENOTDIR' },
    });
    expect(
      await runner.run({ root: path.join(scripts, 'missing') }, [
        'rev-parse',
        '--git-dir',
      ]),
    ).toEqual({ ok: false, error: { kind: 'spawn-failed', code: 'ENOENT' } });
    const streamed = async () => {
      for await (const chunk of runner.stream({ root: file }, [
        'rev-parse',
        '--git-dir',
      ])) {
        void chunk;
      }
    };
    await expect(streamed()).rejects.toBeInstanceOf(GitRunError);
    const afterwards = await runner.run(wt(), ['rev-parse', '--git-dir']);
    expect(afterwards.ok).toBe(true);
  });

  it('ends a call that has a limit, counted from its start, and gives its slot back', async () => {
    const place = path.join(scripts, 'hanging-git');
    const fake = installProgram(place, HANG);
    const runner = createGitRunner({
      ...{
        environment: isolatedEnvironment(),
        processorCount: 1,
        maxProcesses: 1,
      },
      gitPath: fake,
    });
    const limited = () => runner.run(wt(), ['rev-parse'], { limitMs: 400 });
    // The second one waits for the slot of the first, longer than its own limit is.
    const started = performance.now();
    const both = await Promise.all([limited(), limited()]);
    expect(performance.now() - started).toBeGreaterThan(780);
    both.forEach((ended) =>
      expect(ended).toMatchObject({ ok: false, error: { kind: 'killed' } }),
    );
    // Nothing is left to stop once git has ended by itself.
    installProgram(place, '');
    const timers = () =>
      process.getActiveResourcesInfo().filter((one) => one === 'Timeout')
        .length;
    const before = timers();
    await runner.run(wt(), ['rev-parse'], { limitMs: 60_000 });
    expect(timers()).toBeLessThanOrEqual(before);
  });

  it('ends a stream at its limit, and gives its slot back', async () => {
    const place = path.join(scripts, 'hanging-stream-git');
    const fake = installProgram(place, HANG);
    const runner = createGitRunner({
      ...{
        environment: isolatedEnvironment(),
        processorCount: 1,
        maxProcesses: 1,
      },
      gitPath: fake,
    });
    const streamed = async () => {
      for await (const chunk of runner.stream(wt(), ['rev-parse'], {
        limitMs: 400,
      })) {
        void chunk;
      }
    };
    await expect(streamed()).rejects.toMatchObject({
      error: { kind: 'killed' },
    });
    installProgram(place, '');
    expect((await runner.run(wt(), ['rev-parse'])).ok).toBe(true);
  });

  it('never runs more processes than the pool size', async () => {
    const counter = path.join(scripts, 'counter');
    fs.mkdirSync(counter);
    const fake = installProgram(
      path.join(scripts, 'slow-git'),
      `const counter = ${JSON.stringify(counter)};
      const own = counter + '/' + process.pid;
      fs.writeFileSync(own, '');
      fs.appendFileSync(counter + '.peaks', fs.readdirSync(counter).length + '\\n');
      // It ends by itself after a while, so that a test that failed or was stopped leaves none behind.
      const until = Date.now() + 120_000;
      const look = setInterval(() => {
        if (fs.existsSync(counter + '.go') || Date.now() > until) {
          clearInterval(look);
          fs.rmSync(own, { force: true });
        }
      }, 20);`,
    );
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 12,
      maxProcesses: 3,
      gitPath: fake,
    });
    /** The most at once of nine calls for some repositories. Each lasts until as many run as are expected, however slowly they start. */
    const peakFor = async (repositories: number, expected: number) => {
      ['peaks', 'go'].forEach((one) =>
        fs.rmSync(`${counter}.${one}`, { force: true }),
      );
      const ended = Promise.all(
        Array.from({ length: 9 }, (_, at) =>
          // Each in another worktree, as far as the pool is concerned.
          runner.run(
            {
              root: `${wt().root}${'/.'.repeat(at % 2)}`,
              commonDir: `/${at % repositories}`,
            },
            ['rev-parse', '--git-dir'],
          ),
        ),
      );
      await expect
        .poll(() => fs.readdirSync(counter).length)
        .toBeGreaterThanOrEqual(expected);
      // One too many would come now.
      await new Promise((done) => setTimeout(done, 200));
      fs.writeFileSync(`${counter}.go`, '');
      await ended;
      const text = fs.readFileSync(`${counter}.peaks`, 'utf8');
      const peaks = text.trim().split('\n').map(Number);
      expect(peaks).toHaveLength(9);
      return Math.max(...peaks);
    };
    expect(await peakFor(4, 3)).toBe(3);
    // One alone leaves some to the others.
    expect(await peakFor(1, 2)).toBe(2);
  });

  it('cancels a running call and a queued call', async () => {
    const fake = installProgram(path.join(scripts, 'sleepy-git'), HANG);
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
      maxProcesses: 1,
      gitPath: fake,
    });
    const controller = new AbortController();
    const running = runner.run(wt(), ['rev-parse', '--git-dir'], {
      signal: controller.signal,
    });
    const queued = runner.run(wt(), ['rev-parse', '--git-dir'], {
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 100);
    expect(await running).toEqual({ ok: false, error: { kind: 'cancelled' } });
    expect(await queued).toEqual({ ok: false, error: { kind: 'cancelled' } });
  });

  it('streams output and throws GitRunError after the last chunk of a failed call', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
      maxProcesses: 1,
    });
    const chunks: Buffer[] = [];
    for await (const chunk of runner.stream(wt(), ['cat-file', '-p', 'HEAD'])) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString()).toContain('first');
    const failing = async () => {
      for await (const chunk of runner.stream(wt(), [
        'cat-file',
        '-p',
        'no-such-revision',
      ])) {
        void chunk;
      }
    };
    await expect(failing()).rejects.toBeInstanceOf(GitRunError);
  });

  it('stops the process and frees the slot when the consumer stops reading', async () => {
    const marker = path.join(scripts, 'endless-started');
    const pidFile = path.join(scripts, 'endless-pid');
    const fake = installProgram(
      path.join(scripts, 'endless-git'),
      `const [marker, pidFile] = ${JSON.stringify([marker, pidFile])};
      const more = (error) => error ?? process.stdout.write('plumbline\\n'.repeat(1000), more);
      if (!fs.existsSync(marker)) {
        fs.writeFileSync(marker, '');
        fs.writeFileSync(pidFile, String(process.pid));
        more();
      }`,
    );
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
      maxProcesses: 1,
      gitPath: fake,
    });
    for await (const chunk of runner.stream(wt(), ['rev-parse', '--git-dir'])) {
      expect(chunk.length).toBeGreaterThan(0);
      break;
    }
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    expect(() => process.kill(pid, 0)).toThrow();
    const afterStop = await runner.run(wt(), ['rev-parse', '--git-dir']);
    expect(afterStop.ok).toBe(true);
  });

  it('throws TypeError synchronously for a caller that passes -c', () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 1,
      maxProcesses: 1,
    });
    expect(() => runner.run(wt(), ['-c', 'core.pager=less', 'log'])).toThrow(
      TypeError,
    );
    expect(() => runner.stream(wt(), ['-c', 'core.pager=less', 'log'])).toThrow(
      TypeError,
    );
  });
});
