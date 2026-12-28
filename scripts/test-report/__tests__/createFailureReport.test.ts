import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const ROOT = path.join(__dirname, '../../..');
const VITEST = path.join(ROOT, 'node_modules/vitest/vitest.mjs');

describe('the report of failed tests', () => {
  let folder: string;
  const reports = () => path.join(folder, 'reports');
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'test-report-'));
    fs.symlinkSync(
      path.join(ROOT, 'node_modules'),
      path.join(folder, 'node_modules'),
      // The one kind of link to a folder that needs no right on Windows; the others pass it over.
      'junction',
    );
    const report = path.join(__dirname, '../createFailureReport.ts');
    fs.writeFileSync(
      path.join(folder, 'vitest.config.ts'),
      `import { createFailureReport } from ${JSON.stringify(report)};
       export default { test: { reporters: [createFailureReport(${JSON.stringify(reports())})] } };`,
    );
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  /** Runs vitest over one test file with this text. */
  const run = (body: string) => {
    fs.writeFileSync(
      path.join(folder, 'one.test.ts'),
      `import { expect, it } from 'vitest';\n${body}`,
    );
    return spawnSync(process.execPath, [VITEST, 'run', '--root', folder], {
      encoding: 'utf8',
    }).status;
  };

  it('names each failed test with its message, and nothing of the others', () => {
    const body = `it('holds', () => {});
      it('breaks', () => expect(1, 'the count').toBe(2));`;
    expect(run(body)).toBe(1);
    const [name = '', ...more] = fs.readdirSync(reports());
    expect(more).toEqual([]);
    const said = fs.readFileSync(path.join(reports(), name), 'utf8');
    expect(said).toMatch(/one\.test\.ts > breaks\n {2}the count/);
    expect(said).not.toContain('holds');
  });

  it('names a file that could not be run', () => {
    expect(run(`throw new Error('no start');`)).toBe(1);
    const [name = ''] = fs.readdirSync(reports());
    const said = fs.readFileSync(path.join(reports(), name), 'utf8');
    expect(said).toMatch(/one\.test\.ts\n {2}no start/);
  });

  it('keeps the newest twenty, and leaves them when a run passes', () => {
    fs.mkdirSync(reports());
    for (let at = 10; at < 35; at++) {
      fs.writeFileSync(path.join(reports(), `2000-01-${at}.txt`), 'old');
    }
    expect(run(`it('holds', () => {});`)).toBe(0);
    expect(fs.readdirSync(reports())).toHaveLength(25);
    expect(run(`it('breaks', () => expect(1).toBe(2));`)).toBe(1);
    const left = fs.readdirSync(reports()).sort();
    expect(left).toHaveLength(20);
    expect(left[0]).toBe('2000-01-16.txt');
    expect(left.at(-1)).not.toContain('2000');
  });
});
