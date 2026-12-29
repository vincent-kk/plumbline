// Puts the version of the extension on GitHub, with its tag, its text from its CHANGELOG.md and the file to install:
//   pnpm run release        says what it would do, and what is in the way
//   pnpm run release --go   does it
// It makes the package, pushes master, waits until the checks of that commit have passed on every system, and only then makes the
// tag and the release in one step. When it stops on the way, start it again: what is done is not done twice. It uses the sign-in of
// git and of `gh`. The marketplace and npm are left to the owner, who is told at the end what to do for each.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { notesOf } from './lib/notesOf.mjs';
import { testedRun } from './lib/testedRun.mjs';
import { whyNot } from './lib/whyNot.mjs';

const ROOT = path.join(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'out/release');
/** The extension; a release is one of it. */
const EXTENSION = path.join(ROOT, 'apps/vscode');
const PACKAGE = path.join(EXTENSION, 'plumbline.vsix');
const WORKFLOW = 'verify.yml';
/** A push is known to the list of runs after some seconds. */
const LOOKS = 24;
const LOOK_MS = 5_000;
/** Between two looks at a run that takes a quarter of an hour. */
const WAIT_MS = 30_000;

/** Ends the script with a sentence instead of a trace. */
function stop(...sentences) {
  sentences.forEach((one) => console.error(one));
  console.error('RELEASE_STOPPED');
  process.exit(1);
}

/** Runs a program and gives what it printed, or nothing when it failed. */
function ask(program, ...args) {
  const { status, stdout } = spawnSync(program, args, {
    ...{ cwd: ROOT, encoding: 'utf8' },
  });
  return status === 0 ? stdout.trim() : undefined;
}

/** Runs a program whose words the user sees, and stops when it fails. */
function run(program, ...args) {
  console.log(`> ${program} ${args.join(' ')}`);
  const { status } = spawnSync(program, args, {
    ...{ cwd: ROOT, stdio: 'inherit' },
    // Windows starts `pnpm` only by its shell.
    shell: program === 'pnpm' && process.platform === 'win32',
  });
  if (status !== 0) {
    stop(`${program} ${args[0]} failed.`);
  }
}

const linesOf = (text) => text?.split('\n').filter(Boolean) ?? [];
const read = (file) => fs.readFileSync(path.join(EXTENSION, file), 'utf8');

const { version, publisher } = JSON.parse(read('package.json'));
const tag = `v${version}`;
const commit = ask('git', 'rev-parse', 'HEAD') ?? stop('git has no commit.');
const remote = ask(
  'git',
  'ls-remote',
  'origin',
  'refs/heads/master',
  `refs/tags/${tag}`,
);
if (remote === undefined) {
  stop('GitHub cannot be reached.');
}
const there = new Map(
  linesOf(remote).map((line) => line.split('\t').toReversed()),
);
const pushed = there.get('refs/heads/master');
const notes = notesOf(read('CHANGELOG.md'), version);
const reasons = whyNot({
  ...{ version, notes, isTagged: there.has(`refs/tags/${tag}`) },
  branch: ask('git', 'branch', '--show-current') ?? '',
  changed: linesOf(ask('git', 'status', '--porcelain')).map((line) =>
    line.replace(/^.. ?/, ''),
  ),
  waiting: fs
    .readdirSync(path.join(ROOT, '.changeset'))
    .filter((file) => file.endsWith('.md') && file !== 'README.md'),
  isBehind:
    pushed !== undefined &&
    ask('git', 'merge-base', '--is-ancestor', pushed, commit) === undefined,
});
if (reasons.length > 0) {
  stop(...reasons);
}

console.log(`${tag} at ${commit.slice(0, 8)}:\n\n${notes}\n`);
if (!process.argv.includes('--go')) {
  console.log(
    [
      'It would make the package,',
      ...(pushed === commit ? [] : ['push master,']),
      `wait for the checks, and make the tag ${tag} and the release with the package. Add --go to do it.`,
      'RELEASE_PLANNED',
    ].join('\n'),
  );
  process.exit(0);
}

run('pnpm', 'run', 'vscode', 'vsce:package');
fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, `plumbline-${version}.vsix`);
fs.copyFileSync(PACKAGE, file);
const notesFile = path.join(OUT, `notes-${version}.md`);
fs.writeFileSync(notesFile, `${notes}\n`);

if (pushed !== commit) {
  run('git', 'push', 'origin', `${commit}:refs/heads/master`);
}

/** Gives the newest run of the checks for the commit, once there is one. */
async function findRun() {
  for (let look = 0; look < LOOKS; look += 1) {
    const found = ask(
      ...['gh', 'run', 'list', '--workflow', WORKFLOW, '--commit', commit],
      ...['--limit', '1', '--json', 'databaseId', '--jq', '.[].databaseId'],
    );
    if (found) {
      return found;
    }
    await pause(LOOK_MS);
  }
  return stop('GitHub has no run of the checks for this commit.');
}

/** Gives how a run ended, once it has. A lost connection is no end, unless it stays lost. */
async function endOf(run) {
  let missed = 0;
  while (missed < LOOKS) {
    const answer = ask(
      ...['gh', 'run', 'view', run, '--json', 'status,conclusion,jobs'],
    );
    const seen = answer === undefined ? undefined : JSON.parse(answer);
    if (seen?.status === 'completed') {
      return seen;
    }
    missed = seen === undefined ? missed + 1 : 0;
    await pause(WAIT_MS);
  }
  return stop('GitHub no longer answers. Start again to go on waiting.');
}

const id = await findRun();
console.log(
  `Waiting for the checks, run ${id}. This takes a quarter of an hour or more.`,
);
const checked = await endOf(id);
const fault = testedRun(checked);
if (fault !== undefined) {
  stop(
    fault,
    `Jobs that got no machine or ran out of time run again with \`gh run rerun ${id} --failed\`, and all of them with \`gh workflow run ${WORKFLOW}\`.`,
  );
}

run(
  ...['gh', 'release', 'create', tag, file, '--target', commit],
  ...['--title', `Plumbline ${version}`, '--notes-file', notesFile],
);
run('git', 'fetch', 'origin', 'tag', tag);
console.log(
  [
    `For the marketplace: ${file}`,
    `Its page: https://marketplace.visualstudio.com/manage/publishers/${publisher}`,
    'For npm, in a terminal of your own: pnpm run release:npm',
    'RELEASE_OK',
  ].join('\n'),
);
