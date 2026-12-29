import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { temporaryEnvironment } from '@plumbline/tools/src/__tests__/helpers/temporaryEnvironment';

const RUNNER = path.join(__dirname, '../runMeasure.mjs');
const FOLDER = /^plumbline-measure-/;

describe('the runner of measurements', () => {
  let temporary: string;
  beforeEach(() => {
    temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'run-measure-test-'));
  });
  afterEach(() => fs.rmSync(temporary, { recursive: true, force: true }));

  const folders = () =>
    fs.readdirSync(temporary).filter((name) => FOLDER.test(name));
  const run = (
    fixture: string,
    args: string[] = [],
    env: Record<string, string> = {},
  ) => {
    const child = spawn(
      process.execPath,
      [RUNNER, path.resolve(__dirname, 'fixtures', fixture), ...args],
      { env: { ...process.env, ...temporaryEnvironment(temporary), ...env } },
    );
    const said = { text: '' };
    child.stdout.on('data', (chunk) => (said.text += String(chunk)));
    child.stderr.on('data', (chunk) => (said.text += String(chunk)));
    const code = new Promise<number | null>((done) => child.on('close', done));
    return { child, said, code };
  };

  it('lets Node print no token, keeps the other variables and the exit code', async () => {
    const { said, code } = run('sendsToken.ts', ['made-up-token'], {
      NODE_DEBUG: 'http,net,stream',
      NODE_DEBUG_NATIVE: 'TLSWRAP',
      NODE_OPTIONS: '--trace-tls',
      PLUMBLINE_KEPT: 'yes',
    });
    expect(await code).toBe(3);
    expect(said.text).not.toContain('made-up-token');
    expect(said.text).toContain(
      'status 200\noptions none\nnative none\nkept yes\n',
    );
    expect(folders()).toEqual([]);
  });

  it('removes its folder when the entry cannot be bundled', async () => {
    const { said, code } = run('broken.ts');
    expect(await code).toBe(1);
    expect(said.text).toContain('noSuchFile');
    expect(folders()).toEqual([]);
  });

  needs('signals').it.each([
    ['SIGINT', 130],
    ['SIGHUP', 129],
    ['SIGTERM', 143],
  ] as const)(
    'ends the entry and removes its folder at %s',
    async (signal, exit) => {
      const { child, said, code } = run('waits.ts');
      await expect.poll(() => said.text).toContain('waiting');
      expect(folders()).toHaveLength(1);
      child.kill(signal);
      expect(await code).toBe(exit);
      expect(folders()).toEqual([]);
    },
  );

  it('removes what the entry left in the temporary folder', async () => {
    expect(await run('fillsTemporary.ts', ['end']).code).toBe(0);
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  needs('signals').it('removes that also when it is stopped', async () => {
    const stopped = run('fillsTemporary.ts');
    await expect.poll(() => stopped.said.text).toContain('waiting');
    stopped.child.kill('SIGTERM');
    await stopped.code;
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  /** Sends a signal some time after the folder of a run appeared. */
  const endAfter = async (entry: string, ms: number) => {
    const { child, said, code } = run(entry);
    while (folders().length === 0 && child.exitCode === null) {
      await new Promise((done) => setTimeout(done, 1));
    }
    await new Promise((done) => setTimeout(done, ms));
    child.kill('SIGTERM');
    return { code: await code, said: said.text };
  };

  needs('signals').it('ends at a signal while it bundles', async () => {
    // So long that the signal comes before the entry starts.
    const long = path.join(temporary, 'long.ts');
    const line = (n: number) => `export const f${n} = (a: number) => a + ${n};`;
    const lines = Array.from({ length: 200_000 }, (_, n) => line(n));
    fs.writeFileSync(long, `console.log('started');\n${lines.join('\n')}\n`);
    expect(await endAfter(long, 0)).toEqual({ code: 143, said: '' });
    expect(folders()).toEqual([]);
  });

  needs('signals').it(
    'leaves no folder whenever the signal comes',
    async () => {
      for (let ms = 0; ms < 40; ms += 2) {
        expect((await endAfter('waits.ts', ms)).code).toBe(143);
        expect(folders()).toEqual([]);
      }
      // Twenty starts of Node and esbuild.
    },
    120_000,
  );
});
