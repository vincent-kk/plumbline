// Check of the real GitHub that WRITES to it: sends a review and marks of files to a pull request of the user, by the
// code of the extension, and sees how GitHub answers.
// Usage: pnpm run vscode check:github-send --pull <address> [--in <folder>] [--other-commit] [--go]
//        pnpm run vscode check:github-send --rehearse <case>
//   --pull          the address of an open pull request that you wrote
//   --in            a clone of its repository; the folder of the call by default
//   --other-commit  also sends a review for a commit that is not in the pull request
//   --go            does it. Without it nothing is asked and nothing is sent: it only says what it would do.
// It leaves one review with one or two comments, and with --other-commit perhaps a second one. Delete them on the page.
// Files that you have not read are marked and unmarked again; the others are left alone.
// `--go` runs `gh auth token` for github.com, so only the user runs it. `--rehearse` uses a made repository, a fake `gh`
// and a fake server of this machine; the cases are in send/rehearsedSending.ts.
// Its report is a JSON file with counts, times and GitHub's words for a refusal: no token, account, address or title. The
// newest twenty stay. Ctrl-C ends it before the next request; marks that were not taken back by then stay.
import * as path from 'node:path';
import { createGitRunner } from '@plumbline/core/tools/git';
import {
  createGithubClient,
  readCandidates,
  readPullUrl,
  repositoryName,
} from '@plumbline/core/tools/github';
import { openPullDiff } from '@plumbline/core/features/pull-request/diff';
import { createRepoLocator } from '@plumbline/core/tools/repo';
import { abortOnSignals } from '../../measure/github/abortOnSignals';
import { ownGh } from '../../measure/github/ownGh';
import { writeReport } from '@plumbline/core/src/__tests__/helpers/writeReport';
import { choosePlaces } from './send/choosePlaces';
import {
  REHEARSALS,
  REHEARSED,
  rehearsedSending,
} from './send/rehearsedSending';
import { sendCases, type CaseEnd } from './send/sendCases';

const HOSTS = { enterpriseHosts: [], sshHostAliases: {} };
/** GitHub asks for a second between two requests that write. */
const REST_MS = 1_500;

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const isRehearsal = process.argv.includes('--rehearse');
const rehearsal = REHEARSALS.find((one) => one === option('rehearse', ''));
if (isRehearsal && rehearsal === undefined) {
  throw new Error(`--rehearse takes one of ${REHEARSALS.join(', ')}`);
}
const isForOther = process.argv.includes('--other-commit');
const out = option('out', 'out/check-github-send');

/** Aborted when the user ends the run. */
const stopped = abortOnSignals();

const PLAN = [
  'This writes to GitHub with your sign-in of gh:',
  '- one review of the kind "comment" with a comment on a changed line and one beside it,',
  ...(isForOther
    ? ['- one more review, for a commit that is not in the pull request,']
    : []),
  '- up to 50 files marked as viewed, and unmarked again. Those that you have read stay as they are.',
  'The reviews stay until you delete them on the page of the pull request.',
];

/** Reads the pull request, runs the cases and gives what became of them. */
async function run(ends: CaseEnd[]): Promise<void> {
  const address = isRehearsal ? REHEARSED : option('pull', '');
  const pull = readPullUrl(address, HOSTS);
  if (pull === undefined || pull.target.support !== 'supported') {
    throw new Error('--pull takes the address of a pull request on github.com');
  }
  const { repository } = pull.target;
  const fakes = rehearsal && (await rehearsedSending(rehearsal));
  const client = createGithubClient({
    gh: fakes?.gh ?? ownGh(),
    ...(fakes && { addressesOf: fakes.addressesOf }),
    builtIn: {
      readSession: async () => undefined,
      enterpriseServers: () => [],
    },
    accountOf: () => undefined,
  });
  try {
    const folder = path.resolve(fakes?.folder ?? option('in', '.'));
    const runner = createGitRunner({
      ...{ environment: process.env, processorCount: 4 },
    });
    const located = await createRepoLocator(runner).locate(
      path.join(folder, 'any'),
    );
    if (!located.ok || located.value === undefined) {
      throw new Error('--in takes a clone of the repository');
    }
    const { worktree } = located.value;
    const read = await readCandidates(runner, worktree, HOSTS);
    const place = (read.ok ? read.value.candidates : []).find(
      (one) => repositoryName(one.repository) === repositoryName(repository),
    );
    if (place === undefined) {
      throw new Error('no remote of --in is the repository of --pull');
    }
    const { number } = pull;
    const opened = await client.openedPull(repository, number, stopped);
    if (!opened.ok || opened.value === undefined) {
      const why = opened.ok ? 'there is none' : opened.error.kind;
      throw new Error(`the pull request could not be read: ${why}`);
    }
    const { facts, isMine } = opened.value;
    if (!isMine || facts.state !== 'open') {
      throw new Error('this takes an open pull request that you wrote');
    }
    const diff = await openPullDiff(
      runner,
      async () => ({ ok: true, value: facts }),
      { wt: worktree, remote: place.remote, repository, number },
      () => undefined,
      stopped,
    );
    if (!diff.ok) {
      throw new Error(`its commits could not be compared: ${diff.error.kind}`);
    }
    const places = await choosePlaces(runner, worktree, diff.value.files);
    if (places === undefined) {
      throw new Error('it has no file that only adds lines; take another one');
    }
    const cases = sendCases({
      ...{ client, repository, opened: opened.value, places, isForOther },
      restMs: isRehearsal ? 1 : REST_MS,
    });
    for await (const end of cases) {
      ends.push(end);
      stopped.throwIfAborted();
    }
  } finally {
    client.dispose();
    fakes?.dispose();
  }
}

/** Runs it, writes the report and says one line. */
async function main(): Promise<void> {
  if (!isRehearsal && !process.argv.includes('--go')) {
    console.log(PLAN.join('\n'));
    console.log('\nNothing was asked or sent. Run it with --go to begin.');
    return;
  }
  const startedAt = new Date().toISOString();
  const cases: CaseEnd[] = [];
  let failure: string | undefined;
  try {
    await run(cases);
  } catch (error) {
    failure = error instanceof Error ? error.message : 'unknown';
  }
  const wrong = cases.filter(({ isRight }) => !isRight);
  const way = isRehearsal ? 'rehearsal' : 'real';
  const isGood = failure === undefined && wrong.length === 0;
  const report = {
    ...{ verdict: isGood ? 'ok' : 'failed', way, startedAt },
    ...{ endedAt: new Date().toISOString(), cases, failure },
  };
  const text = `${JSON.stringify(report, undefined, 2)}\n`;
  const file = writeReport(out, '.json', text);
  const names = wrong.map(({ name }) => name).join() || '-';
  console.log(
    isGood
      ? `CHECK_GITHUB_SEND_OK way=${way} cases=${cases.length} file=${file}`
      : `CHECK_GITHUB_SEND_FAILED way=${way} cases=${cases.length} failed=${names} file=${file}${failure ? ` why="${failure}"` : ''}`,
  );
  if (!isGood) {
    process.exitCode ??= 1;
  }
}

void main();
