// The measurement of the lookups, rehearsed: a fake `gh` and a fake server of this machine.
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { temporaryEnvironment } from '@plumbline/tools/src/__tests__/helpers/temporaryEnvironment';

const RUNNER = path.join(__dirname, '../../runMeasure.mjs');
const TOOL = path.join(__dirname, '../measurePulls.ts');

describe('the measurement of lookups', () => {
  let temporary: string;
  beforeEach(() => {
    temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'pulls-test-'));
  });
  afterEach(() => fs.rmSync(temporary, { recursive: true, force: true }));

  const run = (...args: string[]) => {
    const child = spawn(
      process.execPath,
      [RUNNER, TOOL, '--rehearse', ...args],
      { env: { ...process.env, ...temporaryEnvironment(temporary) } },
    );
    const said = { text: '' };
    child.stdout.on('data', (chunk) => (said.text += String(chunk)));
    child.stderr.on('data', (chunk) => (said.text += String(chunk)));
    const code = new Promise<number | null>((done) => child.on('close', done));
    return { child, said, code };
  };

  it('asks for the heads of squashed pull requests in both ways, and prints numbers only', async () => {
    const { said, code } = run('--way', 'squashed');
    expect(await code, said.text).toBe(0);
    // The fake server does not know the head of the last one.
    expect(said.text.trim()).toBe(
      'SQUASHED rehearsal pulls=5 landedAsKnown=5 restFound=4 graphqlFound=4 statuses={"200":15} failures={} ghStarts=1',
    );
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  needs('signals').it(
    'stops at a signal and leaves nothing behind',
    async () => {
      const { child, said, code } = run('--way', 'rest-1', '--count', '140');
      await expect
        .poll(() => fs.readdirSync(temporary, { recursive: true }).join(), {
          interval: 5,
        })
        .toContain('plumbline-gh-');
      child.kill('SIGINT');
      expect(await code, said.text).toBe(130);
      expect(said.text).toBe('');
      expect(fs.readdirSync(temporary)).toEqual([]);
    },
  );
});
