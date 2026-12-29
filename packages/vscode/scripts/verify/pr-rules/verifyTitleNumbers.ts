// Checks the rule for commits GitHub names no pull request for, whose title still names one, on a
// public repository: is a commit that a merge made written at the time of that merge, and how many
// commits are others than the merge made, as after the history was rewritten?
// Usage: pnpm run vscode verify:title-numbers --repository cli/cli [--pages 10]
// It clones the commits only from github.com into a temporary folder that is deleted at the end,
// and reads that many pages of a hundred closed pull requests from api.github.com, without a
// sign-in. GitHub answers sixty requests an hour. It prints numbers only.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { readPullNumber } from '@plumbline/core/src/tools/pr-trace/lib/rules/readPullNumber';
import { GITHUB_API } from '@plumbline/core/src/tools/github/constants/api';
import { isRepositoryName } from '@plumbline/core/src/tools/github/lib/remote/isRepositoryName';
import { abortOnSignals } from '../../measure/github/abortOnSignals';
import { createAnonymousPulls } from '../../measure/github/anonymousPulls';
import { countTitles } from './countTitles';

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const [owner = '', repo = ''] = option('repository', '').split('/');
const pages = Number(option('pages', '10'));
if (![owner, repo].every(isRepositoryName) || !(pages >= 1 && pages <= 50)) {
  throw new Error('--repository is <owner>/<name>, and --pages is 1 to 50');
}

/** Runs git with nothing of the user: no configuration, sign-in or home folder. */
function git(cwd: string, args: readonly string[]): string {
  const ran = spawnSync('git', args, {
    ...{ cwd, encoding: 'utf8', maxBuffer: 1 << 28 },
    env: {
      PATH: process.env.PATH,
      ...{ HOME: cwd, GIT_CONFIG_GLOBAL: '/dev/null' },
      ...{ GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
    },
  });
  if (ran.status !== 0) {
    throw new Error(`git ${args[0]} exited ${ran.status}`);
  }
  return ran.stdout;
}

async function main(): Promise<void> {
  const pulls = createAnonymousPulls(
    GITHUB_API.rest,
    { host: 'github.com', kind: 'github', owner, repo },
    abortOnSignals(),
  );
  await pulls.requireLeft(pages);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-titles-'));
  try {
    const root = path.join(folder, 'clone.git');
    const address = `https://github.com/${owner}/${repo}.git`;
    const form = ['-q', '--bare', '--filter=tree:0', '--single-branch'];
    git(folder, ['clone', ...form, address, root]);
    const listed = git(root, ['log', '-z', '--format=%H%x00%at%x00%s']);
    const fields = listed.split('\0');
    const commits = Array.from(
      { length: Math.floor(fields.length / 3) },
      (_, at) => {
        const [commit = '', time = '', title = ''] = fields.slice(
          at * 3,
          at * 3 + 3,
        );
        const number = readPullNumber(title);
        return { commit, authorTime: Number(time), number };
      },
    ).flatMap(({ number, ...rest }) =>
      number === undefined ? [] : { ...rest, number },
    );
    const merged = [];
    for (let page = 1; page <= pages; page++) {
      merged.push(...(await pulls.mergedPulls(page)));
    }
    console.log(
      `TITLE_NUMBERS repository=${owner}/${repo} titled=${commits.length} mergedPulls=${merged.length} ${JSON.stringify(countTitles(commits, merged))}`,
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode ??= 1;
});
