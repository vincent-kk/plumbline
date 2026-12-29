import { performance } from 'node:perf_hooks';
import { symbolCommits } from '#vscode/features/code-lens/lib/symbolCommits';
import type { FileBlame } from '@plumbline/core/tools/blame-engine';
import { createMemoryCacheStore } from '@plumbline/core/src/tools/cache-store/lib/memory/createMemoryCacheStore';
import { readHead, type RepoWorktree } from '@plumbline/core/tools/repo';
import type { MeasuredCopy } from '../copyRepository';
import { spread } from '../spread';
import { startEngine, valueOf } from '../startEngine';

/** How many functions of a file are in sight, each with a lens for the authors and one for the time. */
const FUNCTIONS = 8;

/** Measures how long the texts above the functions of a file wait for names, in a window that knows none. */
export async function measureNames(
  copy: MeasuredCopy,
  rounds: number,
): Promise<void> {
  const store = createMemoryCacheStore();
  const { engine, locate, runner } = startEngine(copy, store);
  let longest: { blame: FileBlame; wt: RepoWorktree } | undefined;
  for (const file of copy.files) {
    const { path, worktree: wt } = await locate(file);
    const head = valueOf(await readHead(runner, wt)) ?? '';
    const { blame } = valueOf(await engine.blameFile(wt, path, head));
    if (blame.lineCount > (longest?.blame.lineCount ?? 0)) {
      longest = { blame, wt };
    }
  }
  if (longest === undefined) {
    throw new Error('no file has a blame');
  }
  const { blame, wt } = longest;
  const height = Math.floor(blame.lineCount / FUNCTIONS);
  const asked = Array.from({ length: FUNCTIONS }, (_, at) =>
    symbolCommits(blame, at * height, (at + 1) * height - 1),
  ).flatMap((commits) => [commits, commits]);
  const times: number[] = [];
  let calls = 0;
  for (let round = 0; round < rounds; round++) {
    const window = startEngine(copy, store);
    // The mail of the user is read once for a window, by whoever needs it first.
    await window.commits.read(wt, []);
    const before = window.calls();
    const started = performance.now();
    await Promise.all(asked.map((all) => window.commits.read(wt, all)));
    times.push(performance.now() - started);
    calls = window.calls() - before;
  }
  console.log(
    `NAMES lines=${blame.lineCount} commits=${new Set(asked.flat()).size} reads=${asked.length} gitCalls=${calls} ${spread(times)}`,
  );
}
