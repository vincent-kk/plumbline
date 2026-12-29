// The check that writes to GitHub, rehearsed: a made repository, a fake `gh` and a fake server of this machine.
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { temporaryEnvironment } from '@plumbline/tools/src/__tests__/helpers/temporaryEnvironment';

const RUNNER = path.join(__dirname, '../../../measure/runMeasure.mjs');
const TOOL = path.join(__dirname, '../checkGithubSend.ts');

interface Report {
  readonly cases: readonly {
    readonly name: string;
    readonly isRight: boolean;
    readonly words: readonly string[];
    readonly seen: Record<string, number>;
  }[];
}

describe('the check that sends to GitHub', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'check-send-'));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  /** Runs it with a home folder of its own, so that nothing of the user is read. */
  const run = async (...args: string[]) => {
    const out = path.join(folder, 'out');
    const child = spawn(
      process.execPath,
      [RUNNER, TOOL, ...args, '--out', out],
      {
        env: {
          ...process.env,
          HOME: folder,
          USERPROFILE: folder,
          ...temporaryEnvironment(folder),
        },
      },
    );
    let said = '';
    child.stdout.on('data', (chunk) => (said += String(chunk)));
    child.stderr.on('data', (chunk) => (said += String(chunk)));
    const status = await new Promise((done) => child.on('close', done));
    const [name] = fs.existsSync(out) ? fs.readdirSync(out) : [];
    const text = name && fs.readFileSync(path.join(out, name), 'utf8');
    const report = text ? (JSON.parse(text) as Report) : undefined;
    return { status, said, report, text };
  };
  const names = (report: Report | undefined) =>
    report?.cases.map(({ isRight, name }) => `${name} ${isRight}`);
  const MARKS = [1, 25, 50].flatMap((size) => [
    ...[`mark-${size} true`, `unmark-${size} true`],
  ]);

  it('says what it would leave, and does nothing without --go', async () => {
    const { report, said, status } = await run(
      '--pull',
      'https://github.com/o/r/pull/7',
    );
    expect(status, said).toBe(0);
    expect(said).toContain('Nothing was asked or sent');
    expect(said).toContain('stay until you delete them');
    expect(report).toBeUndefined();
  });

  it('sends one review, finds it, and takes its marks back', async () => {
    const { report, said, status, text } = await run(
      ...['--rehearse', 'right', '--other-commit'],
    );
    expect(status, said).toBe(0);
    expect(said.trim()).toMatch(
      /^CHECK_GITHUB_SEND_OK way=rehearsal cases=10 /,
    );
    expect(names(report)).toEqual([
      ...['review-without-text true', 'look-up true', ...MARKS],
      ...['marks-as-before true', 'review-of-another-commit true'],
    ]);
    expect(report?.cases[0]?.seen).toEqual({ comments: 2 });
    expect(report?.cases.at(-1)?.words).toEqual([
      'The commit is not part of the pull request',
    ]);
    expect(text).not.toMatch(/made-up|github\.com|Work/);
  });

  it.each<[string, string[], RegExp]>([
    [
      'needs-text',
      [
        ...['review-without-text false', 'review-with-text true'],
        ...['look-up true', ...MARKS, 'marks-as-before true'],
      ],
      /failed=review-without-text /,
    ],
    [
      'refused',
      [
        ...['review-without-text false', 'review-with-text false'],
        ...[...MARKS, 'marks-as-before true'],
      ],
      /failed=review-without-text,review-with-text /,
    ],
    ['lost', ['review-without-text false'], /failed=review-without-text /],
    ['not-own', [], /that you wrote/],
    ['signed-out', [], /could not be read: auth-required/],
  ])('tells what it met: %s', async (rehearsal, cases, line) => {
    const { report, said, status } = await run('--rehearse', rehearsal);
    expect(status, said).toBe(1);
    expect(said).toMatch(line);
    expect(names(report)).toEqual(cases);
  });
});
