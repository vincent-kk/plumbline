// Runs a command and prints which processes of git ran meanwhile, when each began and how long it took:
//   node scripts/ci/traceGit.mjs [--until <text>] <command> [arguments...]
// It ends the command once that prints the text. Lines with `PLUMBLINE_MEASURE` are told at their time among the processes.
// git writes that down by itself (trace2) for whoever has the settings that this script names, so nothing is changed in what
// is looked at. Repositories of the tests have settings of their own, and what the tests start in them is not here.
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/** More than run before the lines that are looked at. */
const MOST_LINES = 80;
const IS_WINDOWS = process.platform === 'win32';
const words = process.argv.slice(2);
const until = words[0] === '--until' ? words.splice(0, 2)[1] : undefined;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'trace-git-'));
const traces = path.join(folder, 'traces');
fs.mkdirSync(traces);
const settings = path.join(folder, 'settings');
fs.writeFileSync(
  settings,
  `[trace2]\n\teventTarget = ${traces.replaceAll('\\', '/')}\n`,
);
const [command = '', ...args] = words;
const child = spawn(command, args, {
  stdio: ['ignore', 'pipe', 'inherit'],
  env: {
    ...process.env,
    GIT_CONFIG_GLOBAL: settings,
    ...(process.env.PLUMBLINE_FIRST_PATH && {
      PATH: [process.env.PLUMBLINE_FIRST_PATH, process.env.PATH].join(
        path.delimiter,
      ),
    }),
  },
  // Windows starts `pnpm` only by its shell. Elsewhere it gets a group, to be ended as a whole.
  ...{ shell: IS_WINDOWS, detached: !IS_WINDOWS },
});
const marks = [];
let rest = '';
child.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  const lines = (rest + chunk).split('\n');
  rest = lines.pop() ?? '';
  for (const line of lines.filter((one) => one.includes('PLUMBLINE_MEASURE'))) {
    marks.push({ at: Date.now(), mark: line.trim() });
  }
  if (until !== undefined && lines.some((line) => line.includes(until))) {
    if (IS_WINDOWS) {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
    } else {
      process.kill(-child.pid, 'SIGTERM');
    }
  }
});
await new Promise((done) => {
  child.once('error', (error) => done(console.error(error.message)));
  child.once('close', done);
});

/** The words of a call without the settings that are the same in each of ours. */
const shortened = (argv) => {
  const kept = [];
  for (let at = 1; at < argv.length; at++) {
    if (argv[at] === '-c') {
      at += 1;
    } else {
      kept.push(argv[at]);
    }
  }
  return kept.join(' ').slice(0, 150);
};

/** Reads what one process wrote; those that git itself started are told with their parent. */
const readTrace = (name) => {
  const events = fs
    .readFileSync(path.join(traces, name), 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line));
  const begin = events.find(({ event }) => event === 'start');
  const end = events.findLast(
    ({ event }) => event === 'atexit' || event === 'exit',
  );
  const at = Date.parse(begin?.time ?? '');
  return Number.isNaN(at)
    ? []
    : [
        {
          at,
          ms: end ? Math.round(end.t_abs * 1_000) : undefined,
          isOurs:
            begin.argv.includes('--literal-pathspecs') ||
            begin.argv.includes('--no-pager'),
          depth: begin.sid.split('/').length - 1,
          folder: path.basename(
            events.find(({ event }) => event === 'def_repo')?.worktree ?? '',
          ),
          words: shortened(begin.argv),
        },
      ];
};

const calls = fs.readdirSync(traces).flatMap(readTrace);
const ours = calls.filter(({ isOurs }) => isOurs);
const start = Math.min(...(ours.length > 0 ? ours : calls).map(({ at }) => at));
console.log(
  `\nTRACE_GIT ${calls.length} processes, ${ours.length} of ours; times from the first of ours`,
);
const told = [...calls, ...marks]
  .toSorted((one, other) => one.at - other.at)
  .slice(0, MOST_LINES);
for (const {
  at,
  depth,
  folder: where,
  isOurs,
  mark,
  ms,
  words: said,
} of told) {
  const time = `${String(at - start).padStart(7)} ms`;
  const text =
    mark ??
    `took ${String(ms ?? '?').padStart(5)}  ${isOurs ? 'ours ' : 'other'}  ${'  '.repeat(depth)}${said} [${where}]`;
  console.log(`${time}  ${text}`);
}
fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
