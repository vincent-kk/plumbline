import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = path.join(__dirname, '../tellFailures.mjs');

describe('what is told of failed tests', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tell-failures-'));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  const write = (name: string, text: string) => {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  /** Runs the script in the folder, and gives what it printed and what the summary of the job got. */
  const tell = () => {
    const summary = path.join(folder, 'summary.md');
    const { status, stdout } = spawnSync(process.execPath, [SCRIPT], {
      cwd: folder,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
    });
    expect(status).toBe(0);
    return { stdout, summary: fs.readFileSync(summary, 'utf8') };
  };

  it('is the newest report of the unit tests and that of the windows', () => {
    write('out/failed-tests/2000-01-01.txt', 'old.test.ts > was\n  before\n');
    write('out/failed-tests/2000-01-02.txt', 'new.test.ts > is\n  now\n');
    write(
      'packages/vscode/out/extension-tests/failure.log',
      'Error: no lens\n',
    );
    const { stdout, summary } = tell();
    expect(summary).toContain('new.test.ts > is\n  now\n');
    expect(summary).toContain('Error: no lens\n');
    expect(summary).not.toContain('old.test.ts');
    expect(stdout).toBe(summary);
  });

  it('says so when no test left a report', () => {
    expect(tell().summary).toContain('No test left a report');
  });

  it('keeps each name when messages are long, and stays below what GitHub takes', () => {
    const failure = (at: number) =>
      `${at}.test.ts > breaks\n  ${'x'.repeat(2_000)}`;
    const some = Array.from({ length: 1_000 }, (_, at) => failure(at));
    write('out/failed-tests/1.txt', some.join('\n\n'));
    const { summary } = tell();
    expect(summary).toContain('\n0.test.ts > breaks\n');
    expect(summary).toContain('\n999.test.ts > breaks\n');
    write('out/failed-tests/2.txt', 'one more line\n'.repeat(200_000));
    fs.rmSync(path.join(folder, 'summary.md'));
    const cut = tell().summary;
    expect(Buffer.byteLength(cut)).toBeLessThan(1_048_576);
    expect(cut).toMatch(/\n~{10}\n\nThe rest is left out/);
  });
});
