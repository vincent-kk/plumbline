import { performance } from 'node:perf_hooks';
import { symbolCommits } from '#vscode/features/code-lens/lib/symbolCommits';
import { symbolSummary } from '#vscode/features/code-lens/lib/symbolSummary';
import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { spread } from '../spread';
import { commitAt, madeUpTable } from './madeUpTable';

const COMMITS = 800;
const RUNS = 25;

/** Measures how long the lenses of a file with one class of many functions take to place. */
export function measureLenses(): void {
  const infos = new Map(
    Array.from({ length: COMMITS }, (_, at): [string, CommitInfo] => [
      commitAt(at),
      {
        ...{ authorName: 'a', authorMail: `${at % 9}@example.invalid` },
        ...{ authorTime: (at * 37) % COMMITS, summary: '' },
      },
    ]),
  );
  for (const [lines, height] of [
    [3000, 20],
    [50_000, 30],
  ] as const) {
    const blame = madeUpTable(lines, COMMITS);
    const places = [
      [0, lines - 1],
      ...Array.from({ length: Math.floor(lines / height) - 1 }, (_, at) => [
        at * height + 1,
        (at + 1) * height,
      ]),
    ] as [number, number][];
    const times: number[] = [];
    for (let run = 0; run < RUNS; run++) {
      const started = performance.now();
      for (const [from, to] of places) {
        symbolCommits(blame, from, to);
        symbolSummary(blame, from, to, infos);
      }
      times.push(performance.now() - started);
    }
    console.log(
      `LENSES lines=${lines} declarations=${places.length} ${spread(times)}`,
    );
  }
}
