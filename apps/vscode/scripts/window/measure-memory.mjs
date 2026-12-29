// Measures whether the memory of a window goes on growing. A hidden window does in some minutes what a user does in hours:
// it reads, edits and compares files, looks at histories, the graph and pull requests, and the repository changes
// meanwhile. After each round all is cleared away that nobody holds, and what is left is written down.
// Usage: pnpm run vscode measure:memory [--minutes 15] [--source <repository>] [--only graph,pulls] [--explain] [--leak 100]
// `--source` works in a copy of a repository on this machine, which is only read; without it a history of 12,000 commits
// is made up. `--only` does some parts of a round alone: files, edits, histories, comparisons, repository, graph, pulls,
// or `idle`, which does nothing and shows how much VS Code goes up and down by itself. `--explain` compares two snapshots
// of the heap, takes some minutes more, and tells what grew and who holds it. Writing them takes gigabytes, so `process`
// tells nothing then. `--leak` holds so many kilobytes for each round on purpose; the measurement is worth something only
// if it notices them.
// It ends with MEMORY_GROWS and fails, or with MEMORY_OK and the most that could grow without being noticed: that is what
// was shown, and not that nothing leaks. The first third of the rounds is left out, for caches fill in it. In fifteen
// minutes a hundred kilobytes a round are told from chance in the history that is made up, and only about half a megabyte
// in a copy of a large repository, where the memory goes up and down more. Two minutes only show that everything runs.
// GitHub is a fake on this machine, and all that is written goes into a temporary folder, but for out/measure-memory.
// Not measured: what a window holds that is open for days, and a graph that stays open; each round closes it.
import * as esbuild from 'esbuild';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { freePort } from './freePort.mjs';
import { refuseSandbox } from './refuseSandbox.mjs';
import { openSessions } from './windowSessions.mjs';

/** Extensions of VS Code that would grow with the repository in the same process. */
const BESIDE_US = ['vscode.git', 'vscode.github', 'vscode.merge-conflict'];

const { values } = parseArgs({
  // pnpm hands its own `--` on.
  args: process.argv.slice(2).filter((one) => one !== '--'),
  options: {
    minutes: { type: 'string', default: '15' },
    source: { type: 'string' },
    only: { type: 'string', default: '' },
    explain: { type: 'boolean', default: false },
    leak: { type: 'string', default: '0' },
  },
});
const minutes = Number(values.minutes);
const leak = Number(values.leak) * 1024;
if (!(minutes > 0) || !(leak >= 0)) {
  throw new Error('--minutes needs a number above 0, and --leak one from 0');
}
refuseSandbox(process.env);

const root = path.join(import.meta.dirname, '../..');
const out = path.join(root, 'out', 'measure-memory');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const suite = path.join(out, 'suite.js');
const tools = path.join(out, 'tools.mjs');
const bundle = (entry, outfile, format, external = []) =>
  esbuild.build({
    entryPoints: [path.join(root, 'scripts', 'measure', 'memory', entry)],
    ...{ bundle: true, platform: 'node', target: 'node20', outfile, format },
    ...{ external, logLevel: 'warning' },
  });
await bundle('window/runMemory.ts', suite, 'cjs', ['vscode']);
await bundle('lib/index.ts', tools, 'esm');
const {
  compareHeaps,
  prepareRepository,
  readHeap,
  ROUNDS_EACH_HOUR,
  tellMemory,
} = await import(pathToFileURL(tools).href);

const session = await openSessions({
  ...{ root, suite, crashFolder: path.join(out, 'crashes') },
});
const { newUserData, runSession, temporaryFolder } = session;
// The settings of this machine reach neither the copy nor the window.
const env = {
  ...process.env,
  ...{ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
};
const plan = prepareRepository(temporaryFolder('m-'), env, values.source);
console.log(
  `MEMORY_REPOSITORY ${values.source === undefined ? 'made up' : 'a copy'}, ${plan.files.length} files, ${plan.pulls.length} pull requests`,
);
const readings = path.join(out, 'readings.jsonl');
const snapshots = temporaryFolder('h-');
const [pagePort, apiPort] = [await freePort(), await freePort()];
const api = `http://127.0.0.1:${apiPort}`;
const ghFolder = temporaryFolder('g-');
const asked = path.join(temporaryFolder('a-'), 'asked.json');
fs.writeFileSync(
  asked,
  JSON.stringify({
    ...{ plan, minutes, leak, readings, pagePort, api, ghFolder },
    only: values.only.split(',').filter((one) => one !== ''),
    token: `seeded-${randomBytes(16).toString('hex')}`,
    ...(values.explain && { snapshots }),
  }),
);
await runSession(
  'memory',
  [
    // There are no others than those of VS Code. These read the repository too, and their memory is not ours.
    ...BESIDE_US.map((name) => `--disable-extension=${name}`),
    '--profile-temp',
    `--user-data-dir=${newUserData()}`,
    `--remote-debugging-port=${pagePort}`,
    plan.root,
  ],
  {
    ...{ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    PLUMBLINE_MEMORY_ASKED: asked,
    PLUMBLINE_MEASURE_FILE: path.join(out, 'measure.log'),
    PLUMBLINE_TEST_GH_FOLDER: ghFolder,
    PLUMBLINE_TEST_API: api,
    PLUMBLINE_TEST_CACHE_DIR: temporaryFolder('c-'),
  },
  // The last round and the snapshots come after the time is over.
  { limitMs: (minutes + 10) * 60_000 },
);
const read = fs
  .readFileSync(readings, 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
const { end, isGrowing, lines } = tellMemory(read);
const { length } = read;
console.log(
  `MEMORY_ROUNDS ${length} in ${read.at(-1).seconds} s; ${ROUNDS_EACH_HOUR} of them are taken for an hour of a user`,
);
lines.forEach((line) => console.log(line));
if (values.explain) {
  console.log(
    'MEMORY_NOTE process is not to be read here: writing a snapshot made it larger',
  );
  const [before, after] = ['before', 'after'].map((name) =>
    readHeap(path.join(snapshots, `${name}.heapsnapshot`)),
  );
  for (const { bytes, count, held, name } of compareHeaps(before, after)) {
    console.log(
      `MEMORY_GROWN ${(bytes / 1024).toFixed(0)} KB, ${count} ${name}: ${held}`,
    );
  }
}
console.log(end);
if (isGrowing) {
  process.exitCode = 1;
}
