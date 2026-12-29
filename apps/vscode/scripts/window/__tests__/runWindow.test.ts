import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { endWindows, runWindow } from '../runWindow.mjs';

/** What each script begins with. */
const BEGINNING = `const fs = require('node:fs');
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);`;

describe('a window with checks', () => {
  let folder: string;
  let said: string[];
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-window-'));
    said = [];
    const note = (line: string) => said.push(line);
    vi.spyOn(console, 'log').mockImplementation(note);
    vi.spyOn(console, 'error').mockImplementation(note);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(folder, { recursive: true, force: true });
  });

  /** That of a shell outside a sandbox, wherever these tests run. */
  const env = { ...process.env, SANDBOX_RUNTIME: undefined };
  const home = () => path.join(folder, 'home');
  const kept = () => path.join(folder, 'kept');
  const userData = () => path.join(home(), 'user-data');
  /** Runs a script for Node in the place of VS Code. */
  const run = (script: string, limits = {}) => {
    const file = path.join(folder, 'script.cjs');
    fs.writeFileSync(file, `${BEGINNING}\n${script}`);
    const args = [file, `--user-data-dir=${userData()}`];
    return runWindow(process.execPath, args, {
      ...{ env, folder, logs: path.join(folder, 'logs'), crashFolder: kept() },
      ...{ hostMs: 300, closeMs: 300, limitMs: 5_000 },
      ...limits,
    });
  };
  const answer = (word: string) =>
    `fs.writeFileSync(process.env.PLUMBLINE_ANSWER_FILE, '${word}')`;

  it('is over when it closes by itself after they passed', async () => {
    await run(`${answer('passed')}; sleep(100)`);
    expect(said).toEqual([
      'Window ended: 0, checks: passed, extension host: no end',
    ]);
  });

  /** Writes a line of a log as VS Code does. */
  const log = (name: string, line: string) => {
    const file = path.join(folder, 'logs', name);
    const [parent, at] = [path.dirname(file), file].map((one) =>
      JSON.stringify(one),
    );
    return `fs.mkdirSync(${parent}, { recursive: true }); fs.appendFileSync(${at}, '${line}\\n')`;
  };
  const hostEnds = (code: number) =>
    log(
      'main.log',
      `[info] Extension host with pid 7 exited with code: ${code}`,
    );
  const LATE = { hostMs: 400, closeMs: 20_000, limitMs: 60_000 };

  it('tells how its extension host ended', async () => {
    await run(`${answer('passed')}; ${hostEnds(0)}`);
    expect(said).toEqual([
      'Window ended: 0, checks: passed, extension host: 0',
    ]);
  });

  it('is closed with all it started when it stays after its extension host, and that is told', async () => {
    const alive = path.join(folder, 'alive');
    const beat = `setInterval(() => require('node:fs').writeFileSync(${JSON.stringify(alive)}, String(process.hrtime.bigint())), 50)`;
    const helper = `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(beat)}], { stdio: 'inherit' })`;
    const agent = log('window/agenthost.log', '[Copilot] Shutting down...');
    const script = `${helper}; ${agent}; ${answer('passed')}; ${hostEnds(0)}; sleep(60_000)`;
    expect(await run(script, LATE)).toBe(true);
    expect(said.slice(0, 3).toSorted()).toEqual([
      '  main.log: [info] Extension host with pid 7 exited with code: 0',
      `  ${path.join('window', 'agenthost.log')}: [Copilot] Shutting down...`,
      'The checks passed, and their window was still open 0.4 s after its extension host ended. It is closed now.',
    ]);
    const last = fs.readFileSync(alive, 'utf8');
    await new Promise((done) => setTimeout(done, 300));
    expect(fs.readFileSync(alive, 'utf8')).toBe(last);
  });

  it.each([
    ['its extension host goes on', () => '', '0.9 s later'],
    ['its extension host broke', () => hostEnds(1), 'after its extension host'],
  ])('is a failure when it stays and %s', async (_, more, told) => {
    const script = `${answer('passed')}; ${more()}; sleep(60_000)`;
    await expect(run(script, { ...LATE, closeMs: 900 })).rejects.toThrow(
      /had not ended well/,
    );
    expect(said[0]).toContain(told);
  });

  it('is not closed while it answers, although an extension host ended before', async () => {
    const script = `${hostEnds(0)}; sleep(800); ${answer('passed')}`;
    expect(await run(script, LATE)).toBe(false);
  });

  it.each([
    ['they failed', answer('failed'), /failed/],
    [
      'they failed and it stays',
      `${answer('failed')}; sleep(60_000)`,
      /failed/,
    ],
    ['it ends before they answer', '', /before its checks gave/],
    [
      'it breaks after they passed',
      `${answer('passed')}; process.exit(3)`,
      /with 3/,
    ],
  ])('is a failure when %s', async (_, script, message) => {
    await expect(run(script)).rejects.toThrow(message);
  });

  it('is a failure when they never answer', async () => {
    await expect(run('sleep(60_000)', { limitMs: 300 })).rejects.toThrow(
      /before its checks gave/,
    );
    expect(said[0]).toContain('no answer within 0.3 s');
  });

  it('is closed when the script that started it is stopped', async () => {
    const running = expect(
      run('sleep(60_000)', { limitMs: 60_000 }),
    ).rejects.toThrow(/before its/);
    await endWindows();
    await running;
  });

  it('is a failure when there is no such program', async () => {
    const options = { env, folder, logs: folder, crashFolder: folder };
    const args = [`--user-data-dir=${userData()}`];
    await expect(runWindow('/nowhere', args, options)).rejects.toThrow(
      'ENOENT',
    );
  });

  it('keeps all that VS Code writes in the folder of its user data, whatever the environment says', async () => {
    const seen = path.join(folder, 'seen');
    const script = `const told = [process.env.VSCODE_PORTABLE, ...process.argv.slice(2), ...fs.readdirSync(${JSON.stringify(home())})];
      fs.writeFileSync(${JSON.stringify(seen)}, told.join('\\n'));
      ${answer('passed')}`;
    await run(script, { env: { ...env, VSCODE_PORTABLE: '/of/the/user' } });
    expect(fs.readFileSync(seen, 'utf8').split('\n')).toEqual([
      home(),
      `--user-data-dir=${userData()}`,
      `--crash-reporter-directory=${path.join(home(), 'crashes')}`,
      // A folder `tmp` would be the one of all temporary files.
      'user-data',
    ]);
  });

  it.each([
    ['none', [], /one --user-data-dir/],
    [
      'two',
      ['--user-data-dir=/a/user-data', '--user-data-dir=/b/user-data'],
      /one --user-data-dir/,
    ],
    [
      'one of another name, which VS Code would not use',
      ['--user-data-dir=/a/u'],
      /named user-data/,
    ],
    ['one that is not whole', ['--user-data-dir=a/user-data'], /whole path/],
  ])('is not started with %s for its user data', async (_, args, message) => {
    const options = { env, folder, logs: folder, crashFolder: folder };
    await expect(runWindow('/nowhere', args, options)).rejects.toThrow(message);
  });

  it('is not started in a sandbox, where VS Code dies and the system shows that to the user', async () => {
    const started = path.join(folder, 'started');
    const inSandbox = { env: { ...env, SANDBOX_RUNTIME: '1' } };
    await expect(
      run(`fs.writeFileSync(${JSON.stringify(started)}, '')`, inSandbox),
    ).rejects.toThrow(/sandbox/);
    expect(fs.existsSync(started)).toBe(false);
  });

  const raise = (signal: NodeJS.Signals) =>
    `process.kill(process.pid, '${signal}')`;
  const crash = () => {
    const pending = path.join(home(), 'crashes/pending');
    const dump = JSON.stringify(path.join(pending, '1-2.dmp'));
    return `fs.mkdirSync(${JSON.stringify(pending)}, { recursive: true }); fs.writeFileSync(${dump}, '')`;
  };

  it('tells of a program in it that crashed, also when the checks passed', async () => {
    await run(`${crash()}; ${answer('passed')}`);
    expect(fs.readdirSync(kept())).toEqual(['1-2.dmp']);
    expect(said[0]).toBe(
      `VS Code recorded a crash: ${path.join(kept(), '1-2.dmp')}`,
    );
  });

  // Signals that no crash has: macOS records a program that ends by the one of a crash, and can show that to the user.
  needs('signals').it.each([
    ['before its checks answered', '', raise('SIGALRM')],
    ['after they passed', answer('passed'), raise('SIGVTALRM')],
    [
      'while it was closed',
      answer('passed'),
      `process.on('SIGTERM', () => ${raise('SIGUSR2')}); setTimeout(() => undefined, 60_000)`,
    ],
  ])('is a failure when VS Code itself crashed %s', async (_, first, end) => {
    const script = `${crash()}; ${hostEnds(0)}; ${first}; ${end}`;
    await expect(run(script)).rejects.toThrow(
      /VS Code itself crashed with SIG/,
    );
    expect(said).toContain(
      `VS Code recorded a crash: ${path.join(kept(), '1-2.dmp')}`,
    );
  });
});
