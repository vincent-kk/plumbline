import { performance } from 'node:perf_hooks';
import { lineGroup } from '@plumbline/core/tools/blame-engine';
import { createMemoryCacheStore } from '@plumbline/core/src/tools/cache-store/lib/memory/createMemoryCacheStore';
import { readHead } from '@plumbline/core/tools/repo';
import type { MeasuredCopy } from '../copyRepository';
import { spread } from '../spread';
import { startEngine, valueOf } from '../startEngine';

type Window = ReturnType<typeof startEngine>;

/** Does what is done until the text at the end of a line of a file is there. */
async function openFile(
  { commits, engine, locate, runner }: Window,
  file: string,
) {
  const { path, worktree } = await locate(file);
  const head = valueOf(await readHead(runner, worktree)) ?? '';
  const { blame, source } = valueOf(
    await engine.blameFile(worktree, path, head),
  );
  const commit = lineGroup(blame, 1)?.commit;
  valueOf(await commits.read(worktree, commit === undefined ? [] : [commit]));
  return source;
}

/** Measures the text at the end of a line of a file that the cache has: the first file of a window, and a later one. */
export async function measureLineEnds(
  copy: MeasuredCopy,
  rounds: number,
): Promise<void> {
  const store = createMemoryCacheStore();
  const first = startEngine(copy, store);
  for (const file of copy.files) {
    await openFile(first, file);
  }
  const [firstTimes, laterTimes]: [number[], number[]] = [[], []];
  let calls = 0;
  for (let round = 0; round < rounds; round++) {
    for (const [at, file] of copy.files.entries()) {
      const window = startEngine(copy, store);
      const other = copy.files[(at + 1) % copy.files.length] ?? file;
      for (const [times, name] of [
        [firstTimes, other],
        [laterTimes, file],
      ] as const) {
        const before = window.calls();
        const started = performance.now();
        if ((await openFile(window, name)) !== 'cache') {
          throw new Error('the cache does not have a file');
        }
        times.push(performance.now() - started);
        calls = window.calls() - before;
      }
    }
  }
  console.log(`LINE_END file=first ${spread(firstTimes)}`);
  console.log(`LINE_END file=later gitCalls=${calls} ${spread(laterTimes)}`);
}
