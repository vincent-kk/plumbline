// Check of the real GitHub: every question the extension asks, a few times each, about commits and
// pull requests of the public cli/cli whose answers are known. One command, one line at the end.
// Usage: pnpm run vscode check:github [--pull <address>] [--out out/check-github] [--seconds 180] [--rehearse <case>]
// It runs `gh auth token` for github.com, so run it as it is only when you mean to.
// `--pull` takes the address of a large pull request on github.com and asks only how its files come from the start and
// from the end, with a request for each hundred of them.
// `--rehearse` uses a fake `gh` and a fake server of this machine; the cases are in
// rehearsedGithub.ts. It sends about thirty requests, one after another, and changes nothing on GitHub.
// Its report is a JSON file with counts, times and kinds of failures: no token, account, title, path or
// picture. The newest twenty stay. A run ends by itself; Ctrl-C ends it at once without a report.
import { performance } from 'node:perf_hooks';
import * as fs from 'node:fs';
import {
  createGithubClient,
  readPullUrl,
  type GithubFailure,
  type GithubRepository,
} from '@plumbline/core/tools/github';
import { createTokenMemory } from '@plumbline/core/src/tools/github/lib/auth/createTokenMemory';
import { apiAddresses } from '@plumbline/core/src/tools/github/lib/client/apiAddresses';
import { createSender } from '@plumbline/core/src/tools/github/lib/client/createSender';
import { sendWithToken } from '@plumbline/core/src/tools/github/lib/client/sendWithToken';
import { abortOnSignals } from '../../measure/github/abortOnSignals';
import { ownGh } from '../../measure/github/ownGh';
import { writeReport } from '@plumbline/core/src/__tests__/helpers/writeReport';
import { createChecks, type Outcome, type StoredCommit } from './createChecks';
import { fileEndChecks } from './fileEndChecks';
import { rehearsedGithub, REHEARSALS } from './rehearsedGithub';

const REPOSITORY: GithubRepository = {
  host: 'github.com',
  kind: 'github',
  owner: 'cli',
  repo: 'cli',
};
const SAMPLE = 'scripts/verify/pr-rules/storedSample.json';

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const folder = option('out', 'out/check-github');
const seconds = Number(option('seconds', '180'));
if (!(seconds > 0)) {
  throw new Error('--seconds is a number above zero');
}
const isRehearsal = process.argv.includes('--rehearse');
const rehearsal = REHEARSALS.find((one) => one === option('rehearse', ''));
if (isRehearsal && rehearsal === undefined) {
  throw new Error(`--rehearse takes one of ${REHEARSALS.join(', ')}`);
}

const address = option('pull', '');
const pull = readPullUrl(address, { enterpriseHosts: [], sshHostAliases: {} });
if (process.argv.includes('--pull') && pull?.target.support !== 'supported') {
  throw new Error('--pull takes the address of a pull request on github.com');
}

/** Aborted when the user ends the run. */
const stopped = abortOnSignals();

const stored = JSON.parse(fs.readFileSync(SAMPLE, 'utf8')) as {
  sha: string;
  T: number[];
}[];
const sample: readonly StoredCommit[] = [
  ...new Map(stored.map(({ sha, T }) => [sha, T])),
].map(([commit, merged]) => ({ commit, merged }));

/** Tells what the user can do about a failure that makes the other questions useless. */
function adviceFor(
  failure: GithubFailure | undefined,
  isFirst: boolean,
): string | undefined {
  switch (failure?.kind) {
    case 'rate-limited': {
      const { retryAfter = 3600, resetAt = Date.now() / 1000 + retryAfter } =
        failure;
      return `run this again after ${new Date(resetAt * 1000).toISOString()}`;
    }
    case 'auth-required':
      return isFirst
        ? 'sign in with gh auth login --hostname github.com and run this again'
        : undefined;
    default:
      return undefined;
  }
}

/** Runs the checks one after another, writes the report and says the verdict. */
async function main(): Promise<void> {
  const fakes = rehearsal && (await rehearsedGithub(rehearsal, sample));
  const deadline = AbortSignal.timeout(seconds * 1000);
  let requestMs: number[] = [];
  let ghStarts = 0;
  const gh = {
    ...(fakes?.gh ?? ownGh()),
    onStart: () => (ghStarts += 1),
  };
  const builtIn = {
    readSession: async () => undefined,
    enterpriseServers: () => [],
  };
  const accountOf = () => undefined;
  const onRequestEnd = ({ durationMs }: { readonly durationMs: number }) =>
    void requestMs.push(Math.round(durationMs));
  const client = createGithubClient({
    ...{ gh, builtIn, accountOf, onRequestEnd },
    ...(fakes && { addressesOf: fakes.addressesOf }),
  });
  // The client has no question that goes from the end alone, so it is sent by the parts that the client is made of.
  const sender = createSender();
  const tokens = createTokenMemory(gh, builtIn, accountOf);
  const checksOf = (signal: AbortSignal) => {
    if (pull?.target.support !== 'supported') {
      return createChecks(client, REPOSITORY, sample, signal);
    }
    const { repository } = pull.target;
    const addresses = (fakes?.addressesOf ?? apiAddresses)(repository);
    return fileEndChecks(
      {
        ...{ addresses, repository },
        ask: (request, stop, read) =>
          sendWithToken(
            ...([sender, tokens, repository, request, stop] as const),
            (response, sendSame) =>
              read(response, (next, readNext) =>
                sendSame(next, readNext, onRequestEnd),
              ),
            onRequestEnd,
          ),
      },
      pull.number,
      signal,
    );
  };
  try {
    const signal = AbortSignal.any([stopped, deadline]);
    const waiting = [...checksOf(signal)];
    const startedAt = new Date().toISOString();
    const checks = [];
    let advice: string | undefined;
    while (advice === undefined) {
      const check = waiting.shift();
      if (check === undefined) {
        break;
      }
      requestMs = [];
      const started = performance.now();
      const outcome = await check.ask().catch((error: unknown): Outcome => {
        const reason = error instanceof Error ? error.name : 'unknown';
        return { wrong: [`it threw ${reason}`] };
      });
      stopped.throwIfAborted();
      const { seen = {}, wrong = [], failure } = outcome;
      const reason = failure && 'reason' in failure ? `:${failure.reason}` : '';
      checks.push({
        name: check.name,
        isRight: failure === undefined && wrong.length === 0,
        ms: Math.round(performance.now() - started),
        requestMs,
        seen,
        wrong,
        ...(failure && { failure: `${failure.kind}${reason}` }),
      });
      advice = deadline.aborted
        ? `${seconds} seconds were not enough; look at the network and run this again`
        : adviceFor(failure, checks.length === 1);
    }
    const failed = checks.filter(({ isRight }) => !isRight);
    const way = isRehearsal ? 'rehearsal' : 'real';
    const report = {
      verdict: failed.length === 0 ? 'ok' : 'failed',
      ...{ way, startedAt, endedAt: new Date().toISOString(), ghStarts },
      checks,
      notAsked: waiting.map(({ name }) => name),
    };
    const text = `${JSON.stringify(report, undefined, 2)}\n`;
    const file = writeReport(folder, '.json', text);
    if (failed.length === 0) {
      console.log(
        `CHECK_GITHUB_OK way=${way} checks=${checks.length} file=${file}`,
      );
      return;
    }
    const next = advice ?? 'the file says what was not as expected';
    const names = failed.map(({ name }) => name).join();
    console.log(
      `CHECK_GITHUB_FAILED way=${way} failed=${names} file=${file} next="${next}"`,
    );
    process.exitCode = 1;
  } finally {
    client.dispose();
    sender.dispose();
    fakes?.dispose();
  }
}

void main().catch((error: unknown) => {
  if (stopped.aborted) {
    return;
  }
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
