// Collects lines of real files of public repositories, with everything the extension would tell of
// them, for the scenes that check.mjs draws. It runs the extension's own blame, readers and
// lookups. Usage: node scripts/measure/runMeasure.mjs scripts/real-scenes/collect/collectCases.ts
//   --out <folder> --repository cli/cli[,…] [--each 2]
// Each repository is cloned from github.com into a temporary folder that is deleted at the end.
// GitHub is asked without a sign-in, sixty times an hour at most; its answers stay in
// <folder>/answers, so that a later run goes on where this one met the limit. No `gh`, no token.
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { BlameGroup } from '@plumbline/core/tools/blame-engine';
import { createGitRunner } from '@plumbline/core/tools/git';
import { isRepositoryName } from '@plumbline/core/src/tools/github/lib/remote/isRepositoryName';
import { abortOnSignals } from '../../measure/github/abortOnSignals';
import type { RealCase } from '../types/realCase';
import {
  LOGGED_KINDS,
  spread,
  type CaseKind,
  type LoggedCommit,
} from './caseKinds';
import { createAnonymousClient } from './createAnonymousClient';
import { readCase, type ChooseGroup } from './readCase';
import { toJson } from '../lib/json';

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const out = path.resolve(option('out', 'out/real-scenes'));
const repositories = option('repository', '').split(',');
const each = Number(option('each', '2'));
const isName = (name: string) => {
  const parts = name.split('/');
  return parts.length === 2 && parts.every(isRepositoryName);
};
if (!repositories.every(isName)) {
  throw new Error(
    'Name public repositories, such as --repository cli/cli, more of them after commas.',
  );
}
if (!(each >= 1)) {
  throw new Error('--each is a number above zero');
}

/** Candidates that are looked at for one case before the kind is given up. */
const TRIES = 12;
/** A file a person reads, and not a very long one. */
const READABLE = /\.(?:[cm]?[jt]sx?|go|py|rs|java|css|scss|md|ya?ml|json|sh)$/;
const GENERATED =
  /(?:^|\/)(?:dist|node_modules|vendor)\/|lock\.(?:json|yaml)$|\.snap$/;
const LINES_MAX = 2000;

const stopped = abortOnSignals();
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-real-'));
/** Nothing of the user: no configuration, sign-in or home folder. */
const environment = {
  PATH: process.env.PATH,
  ...{ HOME: folder, GIT_CONFIG_GLOBAL: '/dev/null' },
  ...{ GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
  ...{ GIT_AUTHOR_NAME: 'Ann Example', GIT_COMMITTER_NAME: 'Ann Example' },
  GIT_AUTHOR_EMAIL: 'ann@example.invalid',
  GIT_COMMITTER_EMAIL: 'ann@example.invalid',
};

/** Runs git to its end; a stop of the run ends it at once. */
async function git(cwd: string, ...args: readonly string[]): Promise<string> {
  const child = spawn('git', ['-c', 'maintenance.auto=false', ...args], {
    ...{ cwd, env: environment, signal: stopped },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const chunks: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
  const code = await new Promise((done, fail) => {
    child.on('error', fail);
    child.on('close', done);
  });
  if (code !== 0) {
    throw new Error(`git ${args[0]} exited ${String(code)}`);
  }
  return Buffer.concat(chunks).toString();
}

/** Reads the history that the clone's branch has, the newest first. */
async function readLog(root: string): Promise<LoggedCommit[]> {
  const format = '--format=%H%x00%P%x00%at%x00%ct%x00%s%x00%b';
  const texts = (await git(root, 'log', '-z', format)).split('\0');
  return Array.from({ length: Math.floor(texts.length / 6) }, (_, at) => {
    const [commit = '', parents = '', author = '', time = '', ...rest] =
      texts.slice(at * 6, at * 6 + 6);
    const [subject = '', body = ''] = rest;
    return {
      ...{ commit, subject, body },
      parents: parents.split(' ').filter(Boolean),
      ...{ authorTime: Number(author), commitTime: Number(time) },
    };
  });
}

const isReadable = (root: string, file: string) => {
  const full = path.join(root, file);
  return (
    READABLE.test(file) &&
    !GENERATED.test(file) &&
    fs.statSync(full, { throwIfNoEntry: false })?.isFile() === true &&
    fs.readFileSync(full, 'utf8').split('\n').length <= LINES_MAX
  );
};

/** The lines the present commit changed. */
const ofHead: ChooseGroup = (groups, head) =>
  groups
    .filter(({ commit }) => commit === head)
    .toSorted((a, b) => b.count - a.count)[0];
/** Lines that are older than the name of their file. */
const ofOldName: ChooseGroup = (groups, head) =>
  groups.find(
    ({ commit, origPath }: BlameGroup) =>
      commit !== head && origPath !== undefined,
  );

async function collect(
  name: string,
  client: ReturnType<typeof createAnonymousClient>['client'],
): Promise<RealCase[]> {
  const root = path.join(folder, name.replace('/', '-'));
  const address = `https://github.com/${name}.git`;
  console.log(`REAL_SCENES step=cloning ${name}`);
  try {
    await git(
      folder,
      'clone',
      '-q',
      '--single-branch',
      '--no-tags',
      address,
      root,
    );
  } catch {
    stopped.throwIfAborted();
    throw new Error(
      `${address} could not be cloned. Check that it is public and that github.com answers, then run this again.`,
    );
  }
  const runner = createGitRunner({ environment, processorCount: 4 });
  const log = await readLog(root);
  const taken = new Set<string>();
  const cases: RealCase[] = [];
  const tryCase = async (
    kind: CaseKind,
    commit: string,
    files: readonly string[],
    choose: ChooseGroup,
  ) => {
    for (const file of files
      .filter((one) => isReadable(root, one))
      .slice(0, 4)) {
      const found = await readCase({ runner, client }, root, file, choose);
      stopped.throwIfAborted();
      if (found !== undefined && !taken.has(found.commit)) {
        taken.add(found.commit).add(commit);
        const title = `${name} ${kind} ${found.commit.slice(0, 7)}`;
        cases.push({ ...found, title, kind });
        return true;
      }
    }
    return false;
  };
  const lines = (text: string) => text.split('\0').filter(Boolean);
  const take = async (
    kind: CaseKind,
    commits: readonly string[],
    filesOf: (commit: string) => Promise<string[]>,
    choose: ChooseGroup,
  ) => {
    let found = 0;
    const open = commits.filter((commit) => !taken.has(commit));
    for (const commit of spread(open).slice(0, each * TRIES)) {
      if (found === each) {
        break;
      }
      await git(root, 'checkout', '-q', '--force', '--detach', commit);
      found += (await tryCase(kind, commit, await filesOf(commit), choose))
        ? 1
        : 0;
    }
    console.log(
      `REAL_SCENES ${name} kind="${kind}" of=${open.length} taken=${found}`,
    );
  };
  // Blame names a merge only for lines that it wrote unlike each parent.
  const combined = '--diff-merges=dense-combined';
  const written = new Set(
    (
      await git(
        root,
        'log',
        '-z',
        '--merges',
        combined,
        '--name-only',
        '--format=%x01%H',
      )
    )
      .split('\x01')
      .filter((entry) => lines(entry).length > 1)
      .map((entry) => (lines(entry)[0] ?? '').trim()),
  );
  for (const [kind, is] of Object.entries(LOGGED_KINDS)) {
    const commits = log
      .filter((one) => one.parents.length > 0 && is(one))
      .filter(({ commit }) => kind !== 'merge' || written.has(commit))
      .map(({ commit }) => commit);
    const show = ['show', '-z', '--format=', '--name-only', '--diff-filter=AM'];
    await take(
      kind as CaseKind,
      commits,
      async (commit) => lines(await git(root, ...show, combined, commit)),
      ofHead,
    );
  }
  const renamed = ['log', '-z', '-M90%', '--diff-filter=R', '--format=%x01%H'];
  const renames = new Map(
    (await git(root, ...renamed, '--name-status'))
      .split('\x01')
      .slice(1)
      .map((entry) => {
        const [commit = '', ...fields] = lines(entry).map((one) => one.trim());
        // A status, the old name and the new one.
        return [commit, fields.filter((_, at) => at % 3 === 2)] as const;
      }),
  );
  await take(
    'renamed file',
    [...renames.keys()],
    async (commit) => renames.get(commit) ?? [],
    ofOldName,
  );
  await git(root, 'checkout', '-q', '--force', '--detach', 'origin/HEAD');
  const here = lines(await git(root, 'ls-files', '-z')).filter((one) =>
    isReadable(root, one),
  );
  const [file] = spread(here);
  if (file !== undefined) {
    fs.appendFileSync(path.join(root, file), 'A line nobody has seen yet.\n');
    await git(
      root,
      'commit',
      '-q',
      '-a',
      '-m',
      'Add a line before it is pushed',
    );
    await tryCase('not pushed', '', [file], ofHead);
  }
  return cases;
}

async function main(): Promise<void> {
  try {
    const { client, sent } = createAnonymousClient(path.join(out, 'answers'));
    const cases: RealCase[] = [];
    for (const name of repositories) {
      cases.push(...(await collect(name, client)));
    }
    const isAnswered = ({ kind, trace }: RealCase) =>
      kind === 'not pushed' || trace?.circumstance === undefined;
    const answered = cases.filter(isAnswered);
    fs.writeFileSync(
      path.join(out, 'cases.json'),
      toJson({ now: Date.now() / 1000, cases: answered }),
    );
    console.log(
      `REAL_SCENES collected=${answered.length} withoutAnswer=${cases.length - answered.length} requests=${sent()}`,
    );
    if (answered.length < cases.length) {
      console.log(
        'GitHub gave no more answers now; run this again in an hour.',
      );
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

void main().catch((error: unknown) => {
  if (!stopped.aborted) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
});
