// Measurement of the data of the branch graph on a copy of a real repository: the references, the
// first rows, all rows, the lanes, the memory, and the texts of the rows on a screen; without and
// with a commit-graph, and with many more references. With the commit-graph every line is followed
// back to its parent, and the pieces are compared with all rows placed at once.
// The uncommitted changes are measured in a made repository, with a large folder git does not
// track and with submodules. It prints numbers only: no path, name or title.
// Usage: pnpm run vscode measure:graph --source <repository> [--refs 10000] [--files 20000]
//          [--untracked 50000]
// The source is only read: the measured repository is a `clone --no-hardlinks --bare` of it in a
// temporary folder, which is deleted at the end. Prints GRAPH_OK when no line leads elsewhere.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { createCommitInfoReader } from '@plumbline/core/tools/blame-engine';
import { readGraphChanges } from '@plumbline/core/src/features/graph/data/lib/changes/readGraphChanges';
import { chooseRefs } from '@plumbline/core/src/features/graph/data/lib/refs/chooseRefs';
import { readGraphRefs } from '@plumbline/core/src/features/graph/data/lib/refs/readGraphRefs';
import { readGraphRows } from '@plumbline/core/src/features/graph/data/lib/rows/readGraphRows';
import type {
  GraphOrder,
  GraphPiece,
} from '@plumbline/core/src/features/graph/data/types/graphRows';
import { checkLanes } from '#vscode/features/graph/view/__tests__/helpers/checkLanes';
import type { Commits } from '#vscode/features/graph/view/__tests__/helpers/laneRows';
import { place } from '#vscode/features/graph/view/__tests__/helpers/place';
import { createLaneLayout } from '#vscode/features/graph/view/lib/lanes/createLaneLayout';
import type {
  LaneLayout,
  LanePiece,
} from '#vscode/features/graph/view/types/lanes';
import {
  createGitRunner,
  type GitError,
  type Result,
} from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

const option = (name: string, fallback?: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? fallback : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`--${name} is required`);
  }
  return value;
};

const ORDERS: readonly GraphOrder[] = ['date', 'author-date', 'topology'];
/** The rows of a high screen, and of a few screens. */
const TEXT_ROWS = [60, 300];
const SCREEN_ROWS = 60;
/** How many places of the graph are drawn. */
const SCREENS = 100;
const RUNS = 5;
const SUBMODULES = 20;

const environment = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  ...{ GIT_AUTHOR_NAME: 'A', GIT_AUTHOR_EMAIL: 'a@example.invalid' },
  ...{ GIT_COMMITTER_NAME: 'A', GIT_COMMITTER_EMAIL: 'a@example.invalid' },
};
const runner = createGitRunner({
  environment,
  processorCount: 2,
  maxProcesses: 2,
});

/** Sets a repository up; what is measured goes through the runner of the extension. */
function git(cwd: string, args: readonly string[], input?: string): string {
  // A clone or a fetch would else tidy in the background, and write a commit-graph.
  const ran = spawnSync('git', ['-c', 'maintenance.auto=false', ...args], {
    ...{ cwd, input, env: environment, encoding: 'utf8' },
    maxBuffer: 1 << 28,
  });
  if (ran.status !== 0) {
    throw new Error(`git ${args[0]} exited ${ran.status}`);
  }
  return ran.stdout;
}

const valueOf = <T>(result: Result<T, GitError>): T => {
  if (!result.ok) {
    throw new Error(`a read failed: ${result.error.kind}`);
  }
  return result.value;
};

/** Runs something several times and gives its last result and the middle of its times. */
async function timed<T>(work: () => Promise<T>): Promise<[T, string]> {
  const times: number[] = [];
  let last: T | undefined;
  for (let run = 0; run < RUNS; run++) {
    const started = performance.now();
    last = await work();
    times.push(performance.now() - started);
  }
  times.sort((a, b) => a - b);
  return [last as T, (times[RUNS >> 1] ?? 0).toFixed(1)];
}

setFlagsFromString('--expose-gc');
const collect = runInNewContext('gc') as () => void;
/** The memory in use, without what can be freed. */
const heap = () => {
  collect();
  return process.memoryUsage().heapUsed;
};

/** Joins the pieces to commits with their parents, as the checker takes them. */
const commitsOf = (pieces: readonly GraphPiece[]): Commits =>
  pieces.flatMap(({ commits, parents, parentStarts }) =>
    [...commits].map(
      (commit, row) =>
        [
          commit,
          [...parents.subarray(parentStarts[row], parentStarts[row + 1])],
        ] as const,
    ),
  );

/** Follows every line of a graph, and compares its pieces with all rows placed at once. */
function isPlacedRight(
  commits: Commits,
  layout: LaneLayout,
  placed: readonly LanePiece[],
): boolean {
  const whole = place(commits);
  const differs = (['lanes', 'lines'] as const).some((field) => {
    const joined = placed.flatMap((piece) => [...piece[field]]);
    return joined.some((value, at) => value !== whole[field][at]);
  });
  const { segments } = layout;
  return !differs && checkLanes(commits, { ...whole, segments }).length === 0;
}

/**
 * Reads and places all rows of one state in one order.
 * @param isChecked - Whether every line is followed too, which takes much longer.
 */
async function measureRows(
  state: string,
  wt: RepoWorktree,
  order: GraphOrder,
  isChecked: boolean,
): Promise<{ isRight: boolean; pieces: readonly GraphPiece[] }> {
  const refs = valueOf(await readGraphRefs(runner, wt));
  const { starts } = chooseRefs(refs, {}, 0);
  const stashes = refs.stashes.map(({ commit }) => commit);
  const selection = { starts, stashes, order, firstParentOnly: false };
  const firsts: number[] = [];
  const before = heap();
  const [pieces, allMs] = await timed(async () => {
    const taken: GraphPiece[] = [];
    const started = performance.now();
    valueOf(
      await readGraphRows(runner, wt, selection, (piece) => {
        if (taken.push(piece) === 1) {
          firsts.push(performance.now() - started);
        }
      }),
    );
    return taken;
  });
  const heapKb = Math.round((heap() - before) / 1024);
  const arrays = pieces.flatMap((piece) =>
    Object.values(piece).filter((value) => ArrayBuffer.isView(value)),
  );
  const bytes = arrays.reduce((sum, { byteLength }) => sum + byteLength, 0);
  const [[layout, placed], lanesMs] = await timed(async () => {
    const lanes = createLaneLayout();
    return [lanes, pieces.map((piece) => lanes.add(piece))] as const;
  });
  const commits = commitsOf(pieces);
  const screens: number[] = [];
  const last = Math.max(0, commits.length - SCREEN_ROWS);
  for (let at = 0; at < SCREENS; at++) {
    const from = Math.floor((last * at) / SCREENS);
    const started = performance.now();
    layout.segments(from, Math.min(from + SCREEN_ROWS, commits.length));
    screens.push(performance.now() - started);
  }
  const isRight = !isChecked || isPlacedRight(commits, layout, placed);
  firsts.sort((a, b) => a - b);
  screens.sort((a, b) => a - b);
  console.log(
    `GRAPH_ROWS state=${state} order=${order} starts=${starts.length} rows=${commits.length} pieces=${pieces.length} firstMs=${(firsts[RUNS >> 1] ?? 0).toFixed(1)} allMs=${allMs} arraysKb=${Math.round(bytes / 1024)} heapKb=${heapKb}`,
  );
  console.log(
    `GRAPH_LANES state=${state} order=${order} allMs=${lanesMs} width=${placed.at(-1)?.width ?? 0} screenMedianMs=${(screens[SCREENS >> 1] ?? 0).toFixed(2)} screenMaxMs=${(screens.at(-1) ?? 0).toFixed(2)} check=${isChecked ? (isRight ? 'right' : 'wrong') : 'not-run'}`,
  );
  return { isRight, pieces };
}

/** Measures one state of the copied repository. */
async function measureState(
  state: string,
  wt: RepoWorktree,
  isChecked = false,
) {
  const [refs, ms] = await timed(async () =>
    valueOf(await readGraphRefs(runner, wt)),
  );
  const { branches, remoteBranches, tags, stashes } = refs;
  const lists = [branches, remoteBranches, tags, stashes];
  const count = lists.reduce((sum, { length }) => sum + length, 0);
  console.log(`GRAPH_REFS state=${state} refs=${count} ms=${ms}`);
  const results = [];
  for (const order of ORDERS) {
    results.push(await measureRows(state, wt, order, isChecked));
  }
  return results;
}

/** Measures the texts of the first rows, each time by a reader that remembers nothing. */
async function measureTexts(wt: RepoWorktree, [first]: readonly GraphPiece[]) {
  const { commits, newIds, idBytes } = first!;
  for (const rows of TEXT_ROWS) {
    const ids = [...commits.subarray(0, rows)].map((number) =>
      Buffer.from(
        newIds.subarray(number * idBytes, (number + 1) * idBytes),
      ).toString('hex'),
    );
    const [texts, ms] = await timed(async () =>
      valueOf(await createCommitInfoReader(runner).read(wt, ids)),
    );
    console.log(`GRAPH_TEXTS rows=${ids.length} read=${texts.size} ms=${ms}`);
  }
}

/** Makes a repository and measures its uncommitted changes in three states. */
async function measureStatus(folder: string) {
  const root = path.join(folder, 'made');
  fs.mkdirSync(root);
  git(root, ['init', '-q', '-b', 'main']);
  const fill = (name: string, count: number) => {
    for (let at = 0; at < count; at++) {
      const parent = path.join(root, name, String(at % 100));
      if (at < 100) {
        fs.mkdirSync(parent, { recursive: true });
      }
      fs.writeFileSync(path.join(parent, `${at}.txt`), `${at}\n`);
    }
  };
  fill('tracked', Number(option('files', '20000')));
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'Files']);
  const gitDir = path.join(root, '.git');
  const wt = { root, gitDir, commonDir: gitDir, partialClone: false };
  const measure = async (state: string) => {
    const [{ changed, untracked }, ms] = await timed(async () =>
      valueOf(await readGraphChanges(runner, wt)),
    );
    console.log(
      `GRAPH_STATUS state=${state} changed=${changed} untracked=${untracked} ms=${ms}`,
    );
  };
  await measure('clean');
  fill('untracked', Number(option('untracked', '50000')));
  await measure('untracked-folder');
  fs.rmSync(path.join(root, 'untracked'), { recursive: true, maxRetries: 5 });
  const inner = path.join(folder, 'inner');
  fs.mkdirSync(inner);
  git(inner, ['init', '-q', '-b', 'main']);
  git(inner, ['commit', '-q', '--allow-empty', '-m', 'Inner']);
  for (let at = 0; at < SUBMODULES; at++) {
    const add = ['submodule', 'add', '-q', inner, `sub${at}`];
    git(root, ['-c', 'protocol.file.allow=always', ...add]);
  }
  git(root, ['commit', '-q', '-m', 'Submodules']);
  await measure('submodules');
}

async function main(): Promise<void> {
  const source = path.resolve(option('source'));
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-graph-'));
  try {
    const root = path.join(folder, 'clone.git');
    git(folder, ['clone', '-q', '--no-hardlinks', '--bare', source, root]);
    // A clone has the branches and tags only.
    git(root, ['fetch', '-q', source, '+refs/remotes/*:refs/remotes/*']);
    const info = path.join(root, 'objects/info');
    for (const name of ['commit-graph', 'commit-graphs']) {
      fs.rmSync(path.join(info, name), { recursive: true, force: true });
    }
    const wt = { root, gitDir: root, commonDir: root, partialClone: false };
    const results = await measureState('no-commit-graph', wt);
    git(root, ['commit-graph', 'write', '--reachable']);
    results.push(...(await measureState('commit-graph', wt, true)));
    await measureTexts(wt, results.at(-1)?.pieces ?? []);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const more = Array.from(
      { length: Number(option('refs', '10000')) },
      (_, at) => `create refs/remotes/made/branch-${at} ${head}\n`,
    );
    git(root, ['update-ref', '--stdin'], more.join(''));
    git(root, ['pack-refs', '--all']);
    results.push(...(await measureState('many-refs', wt)));
    await measureStatus(folder);
    if (results.every(({ isRight }) => isRight)) {
      console.log('GRAPH_OK');
    } else {
      console.log('GRAPH_FAILED: a line leads to another commit than a parent');
      process.exitCode = 1;
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
