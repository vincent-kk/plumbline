// filid:contract AC-src-made-up-program
import { spawn, spawnSync, type SpawnSyncOptions } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { launcherOf, systemKind } from '@tools/platform';
import { installProgram } from './installProgram';

/** What a command line can lose or change on its way. */
const ARGUMENTS = [
  ...['', ' ', 'a b', '"', 'a"b c"', String.raw`a\b`, String.raw`a b\\`],
  ...[String.raw`\"`, String.raw`a\\"b`, "it's", '$(id) %PATH% `id` *'],
  ...['one\ntwo\r\nthree', '--flag=한글 é 🚪', '-e', '&& exit 7'],
];
const EVERY_BYTE = Buffer.from(Array.from({ length: 256 }, (_, at) => at));

/** Gives what the product starts for a program, and the arguments that it puts before its own. */
const startOf = (file: string, env: NodeJS.ProcessEnv = process.env) => {
  const launcher = launcherOf(file, env, systemKind());
  if ('failure' in launcher) {
    throw new Error(`${file} cannot be started`);
  }
  return launcher;
};
const run = (
  program: string,
  given: readonly string[] = [],
  options: SpawnSyncOptions = {},
) => {
  const { args, file } = startOf(program, options.env);
  return spawnSync(file, [...args, ...given], options);
};

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

describe('a made-up program', () => {
  let folder: string;
  beforeEach(() => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-made-'));
    folder = path.join(parent, "it's a folder");
  });
  afterEach(() =>
    fs.rmSync(path.dirname(folder), { recursive: true, force: true }),
  );
  const at = (name: string) => path.join(folder, name);
  const numberIn = (file: string) =>
    fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) : 0;

  it('gets its arguments as they were given', () => {
    const file = installProgram(
      ...([at('tell'), 'process.stdout.write(JSON.stringify(args))'] as const),
    );
    const { stdout } = run(file, ARGUMENTS);
    expect(JSON.parse(String(stdout))).toEqual(ARGUMENTS);
  });

  it('reads and writes bytes as they are, on each of its pipes', () => {
    const body = `const read = fs.readFileSync(0);
      process.stdout.write(read);
      process.stderr.write(Buffer.from(read).reverse());`;
    const file = installProgram(at('pass'), body);
    const { stderr, stdout } = run(file, [], { input: EVERY_BYTE });
    expect(stdout).toEqual(EVERY_BYTE);
    expect(stderr).toEqual(Buffer.from(EVERY_BYTE).reverse());
  });

  it.each([0, 1, 130, 255])('ends with the code %i of its script', (code) => {
    const file = installProgram(at('end'), `process.exit(${code});`);
    expect(run(file)).toMatchObject({ status: code, signal: null });
  });

  it('is found by its name in its folder alone, and gets the variables of the caller', () => {
    const body =
      'process.stdout.write(JSON.stringify([self, cwd, process.env]));';
    const file = installProgram(
      at('named'),
      `const cwd = process.cwd(); ${body}`,
    );
    const cwd = fs.realpathSync.native(folder);
    const env = { PATH: folder, KEPT: 'a  b' };
    const { stdout } = run('named', [], { cwd, env });
    const [self, ranIn, seen] = JSON.parse(String(stdout));
    expect([self, ranIn]).toEqual([file, cwd]);
    expect(seen).toMatchObject(env);
  });

  it('does what it was told when it started, also when another one is put in its place just then', () => {
    const file = installProgram(at('early'), 'process.exit(3);');
    // What a start has read of it before the other one comes.
    const begun = path.join(folder, `begun${path.extname(file)}`);
    fs.copyFileSync(file, begun);
    installProgram(at('early'), 'process.exit(4);');
    expect([run(begun).status, run(file).status]).toEqual([3, 4]);
  });

  it('does what it was told last', () => {
    installProgram(at('again'), 'process.exit(1);');
    const file = installProgram(at('again'), 'process.exit(2);');
    expect(run(file).status).toBe(2);
  });

  it('is one process to who ends it, and what it started apart goes on', async () => {
    const [own, other] = [at('own'), at('other')];
    const apart = `require('node:fs').writeFileSync(${JSON.stringify(other)}, String(process.pid)); setTimeout(() => {}, 60_000);`;
    const file = installProgram(
      at('stay'),
      `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(apart)}], { detached: true, stdio: 'ignore' });
      fs.writeFileSync(${JSON.stringify(own)}, String(process.pid));
      setTimeout(() => {}, 60_000);`,
    );
    const launcher = startOf(file);
    const child = spawn(launcher.file, launcher.args, { stdio: 'ignore' });
    const ended = new Promise((done) => child.once('exit', done));
    await expect.poll(() => numberIn(own)).toBeGreaterThan(0);
    await expect.poll(() => numberIn(other)).toBeGreaterThan(0);
    child.kill('SIGKILL');
    await ended;
    try {
      await expect.poll(() => isRunning(numberIn(own))).toBe(false);
      expect(isRunning(numberIn(other))).toBe(true);
    } finally {
      process.kill(numberIn(other), 'SIGKILL');
    }
  });
});
