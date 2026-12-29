// Tells the names and messages of the tests that failed last: `pnpm run report:failures`. GitHub names a file for the
// summary of a job, which gets them too.
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Where the reporter of vitest.config.ts writes; the last name is the newest report. */
const UNIT_REPORTS = path.join('out', 'failed-tests');
/** Where the checks in the windows of `test:extension` write. */
const WINDOW_REPORT = path.join(
  ...['packages', 'vscode'],
  ...['out', 'extension-tests', 'failure.log'],
);
/** A message can hold a whole file in one line, and would leave no room for the names of others. */
const LINE_MAX = 300;
/** GitHub shows nothing of a summary above 1 MiB, which the words around the reports count to. */
const BYTES_MAX = 1_000_000;
/** Longer than any fence that a message is likely to hold. */
const FENCE = '~'.repeat(10);

const newestUnitReport = () =>
  fs.existsSync(UNIT_REPORTS)
    ? fs
        .readdirSync(UNIT_REPORTS)
        .sort()
        .slice(-1)
        .map((name) => path.join(UNIT_REPORTS, name))
    : [];

/** Gives the reports as one Markdown text. */
function told(files) {
  if (files.length === 0) {
    return 'No test left a report. The log of the run tells why it failed.\n';
  }
  const lines = files
    .map((file) => fs.readFileSync(file, 'utf8'))
    .join('\n')
    .split('\n')
    .map((line) => line.slice(0, LINE_MAX));
  const bytes = Buffer.from(lines.join('\n'));
  const shown = bytes.subarray(0, BYTES_MAX).toString();
  const rest =
    bytes.length > BYTES_MAX
      ? `\nThe rest is left out. All of it is in ${files.join(' and ')}.\n`
      : '';
  return `## Failed tests\n\n${FENCE}\n${shown}\n${FENCE}\n${rest}`;
}

const text = told([
  ...newestUnitReport(),
  ...(fs.existsSync(WINDOW_REPORT) ? [WINDOW_REPORT] : []),
]);
const summary = process.env.GITHUB_STEP_SUMMARY;
if (summary) {
  fs.appendFileSync(summary, text);
}
process.stdout.write(text);
