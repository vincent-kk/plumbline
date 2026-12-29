// The check of the real GitHub, rehearsed: a fake `gh` and a fake server of this machine.
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { temporaryEnvironment } from '@plumbline/tools/src/__tests__/helpers/temporaryEnvironment';

const RUNNER = path.join(__dirname, '../../../measure/runMeasure.mjs');
const TOOL = path.join(__dirname, '../checkGithub.ts');
const NAMES = [
  'one-commit',
  'commits-1',
  'commits-10',
  'commits-25',
  'unknown-commit',
  'numbers',
  'open-list',
  'requested-list',
  'merged-pull',
  'open-pull',
  'missing-pull',
  'squashed-heads',
];

interface Report {
  readonly verdict: string;
  readonly way: string;
  readonly checks: readonly {
    readonly name: string;
    readonly isRight: boolean;
    readonly wrong: readonly string[];
    readonly failure?: string;
    readonly seen: Record<string, number>;
    readonly requestMs: readonly number[];
  }[];
  readonly notAsked: readonly string[];
}

describe('the check of the real GitHub', () => {
  let folder: string;
  let out: string;
  let temporary: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'check-github-'));
    out = path.join(folder, 'out');
    temporary = path.join(folder, 'tmp');
    fs.mkdirSync(temporary);
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  const run = (fake: string, ...more: string[]) => {
    const child = spawn(
      process.execPath,
      [RUNNER, TOOL, '--rehearse', fake, '--out', out, ...more],
      { env: { ...process.env, ...temporaryEnvironment(temporary) } },
    );
    const said = { text: '' };
    child.stdout.on('data', (chunk) => (said.text += String(chunk)));
    child.stderr.on('data', (chunk) => (said.text += String(chunk)));
    const code = new Promise<number | null>((done) => child.on('close', done));
    return { child, said, code };
  };
  const reports = () => (fs.existsSync(out) ? fs.readdirSync(out) : []);
  const readReport = () => {
    expect(reports()).toHaveLength(1);
    const text = fs.readFileSync(path.join(out, reports()[0] ?? ''), 'utf8');
    return { text, report: JSON.parse(text) as Report };
  };

  it('asks every question of the extension, says one line and writes what it saw', async () => {
    const { said, code } = run('right');
    expect(await code, said.text).toBe(0);
    const { text, report } = readReport();
    expect(said.text.trim()).toBe(
      `CHECK_GITHUB_OK way=rehearsal checks=12 file=${path.join(out, reports()[0] ?? '')}`,
    );
    expect(report).toMatchObject({
      verdict: 'ok',
      way: 'rehearsal',
      ghStarts: 1,
      notAsked: [],
    });
    expect(report.checks.map(({ name }) => name)).toEqual(NAMES);
    expect(report.checks[3]?.seen).toEqual({
      commits: 25,
      known: 25,
      withStoredPulls: 25,
      titles: 25,
      pictures: 25,
    });
    expect(report.checks[3]?.requestMs).toHaveLength(1);
    // The rehearsed token, titles, logins and pictures.
    expect(text + said.text).not.toMatch(/made-up|Title|Work|ann|avatars/);
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  it('asks how the files of one pull request come from both ends, and names none of them', async () => {
    const { said, code } = run(
      ...(['right', '--pull', 'https://github.com/o/r/pull/7'] as const),
    );
    expect(await code, said.text).toBe(0);
    const { text, report } = readReport();
    expect(report.checks.map(({ name, seen }) => [name, seen])).toEqual([
      [
        'files-from-start',
        { questions: 3, files: 250, totalCount: 250, changedFiles: 250 },
      ],
      [
        'files-from-end',
        {
          ...{ last: 100, lastFrom: 150, lastTo: 249 },
          ...{ saysMoreAfter: 0, saysMoreBefore: 1 },
          ...{ former: 100, formerFrom: 50, formerTo: 149 },
        },
      ],
      ['both-ends-at-once', { fromStart: 100, fromEnd: 100 }],
    ]);
    expect(report.checks[2]?.requestMs).toHaveLength(2);
    expect(text + said.text).not.toMatch(/made-up|github\.com/);
  });

  it('takes no other address than that of a pull request', async () => {
    const { said, code } = run('right', '--pull', 'https://github.com/o/r');
    expect(await code).toBe(1);
    expect(said.text).toContain('--pull takes the address');
  });

  it('names each answer that is not as expected, and asks the others all the same', async () => {
    const { said, code } = run('other');
    expect(await code).toBe(1);
    expect(said.text).toMatch(
      /^CHECK_GITHUB_FAILED way=rehearsal failed=commits-25,open-list file=\S+ next="/,
    );
    const { report } = readReport();
    expect(report.checks.map(({ name }) => name)).toEqual(NAMES);
    const wrong = report.checks.filter(({ isRight }) => !isRight);
    expect(wrong).toMatchObject([
      { name: 'commits-25', wrong: ['no picture'] },
      { name: 'open-list', failure: 'failed:status-502' },
    ]);
  });

  it.each([
    ['signed-out', 'gh auth login --hostname github.com', 0],
    ['limited', 'run this again after 20', 1],
  ])('ends when %s, and says what to do', async (fake, next, requests) => {
    const { said, code } = run(fake);
    expect(await code).toBe(1);
    expect(said.text).toContain('failed=one-commit ');
    expect(said.text).toContain(next);
    const { report } = readReport();
    expect(report.notAsked).toEqual(NAMES.slice(1));
    expect(report.checks[0]?.requestMs).toHaveLength(requests);
  });

  it('ends by itself when GitHub does not answer', async () => {
    const { said, code } = run('silent', '--seconds', '1');
    expect(await code).toBe(1);
    expect(said.text).toContain('failed=one-commit ');
    expect(said.text).toContain('1 seconds were not enough');
    expect(readReport().report.notAsked).toEqual(NAMES.slice(1));
    expect(fs.readdirSync(temporary)).toEqual([]);
  });

  needs('signals').it(
    'writes nothing and leaves nothing behind when it is stopped',
    async () => {
      const { child, said, code } = run('silent');
      await expect
        .poll(() => fs.readdirSync(temporary, { recursive: true }).join())
        .toContain('calls');
      child.kill('SIGINT');
      expect(await code, said.text).toBe(130);
      expect(said.text).toBe('');
      expect(reports()).toEqual([]);
      expect(fs.readdirSync(temporary)).toEqual([]);
    },
  );
});
