import * as vscode from 'vscode';
import { askPages } from '#vscode/__tests__/extension/askPages';
import { drawingBytes } from '#vscode/__tests__/extension/drawingBytes';
import { evaluateInPages } from '#vscode/__tests__/extension/evaluateInPages';
import { pause, snapshot } from '#vscode/__tests__/extension/windowHelpers';
import { collectGarbage } from '@plumbline/tools/src/__tests__/helpers/collectGarbage';
import type { Reading } from '../types';

/** What Node still waits for, by its own names, and how it is told. */
const RESOURCES = {
  Timeout: 'timers',
  FSEventWrap: 'watches',
  ProcessWrap: 'processes',
} as const;

const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);
/** Adds up one number of some answers. */
const numberIn = (answers: readonly unknown[], name: string) =>
  sum(
    answers.map((one) =>
      Number((one as Record<string, unknown> | undefined)?.[name] ?? 0),
    ),
  );

/**
 * Counts the nodes of each page by its title, all of them and those that are in its document. The rest was taken out of
 * the page, and something holds it, or belongs to the frame that VS Code puts around a page.
 */
async function countNodes(
  pagePort: number,
  counters: readonly unknown[],
): Promise<Record<string, number>> {
  const drawn = await evaluateInPages(
    pagePort,
    `(() => {
      if (!page) return undefined;
      const walk = page.createTreeWalker(page);
      let count = 1;
      while (walk.nextNode()) count += 1;
      return { title: page.title, count };
    })()`,
  );
  const counts: Record<string, number> = {};
  drawn.forEach((one, at) => {
    const { count = 0, title = 'a page' } = (one ?? {}) as {
      readonly count?: number;
      readonly title?: string;
    };
    counts[`nodes of ${title}`] = numberIn([counters[at]], 'nodes');
    counts[`nodes drawn in ${title}`] = count;
  });
  return counts;
}

/** Clears the memory away that nobody holds, twice, since what the first time frees can hold something itself. */
async function clear(pagePort: number): Promise<void> {
  for (let time = 0; time < 2; time++) {
    await collectGarbage();
    await askPages(pagePort, 'HeapProfiler.collectGarbage');
    await pause(150);
  }
}

/** Reads the memory after a round, once all of it was cleared that nobody holds. */
export async function readMemory(
  pagePort: number,
): Promise<Pick<Reading, 'counts' | 'memory'>> {
  await clear(pagePort);
  const heaps = await askPages(pagePort, 'Runtime.getHeapUsage');
  const pages = await askPages(pagePort, 'Memory.getDOMCounters');
  const { arrayBuffers, external, heapUsed, rss } = process.memoryUsage();
  const waiting: Record<string, number> = {
    ...{ timers: 0, watches: 0, processes: 0 },
  };
  for (const kind of process.getActiveResourcesInfo()) {
    const name = RESOURCES[kind as keyof typeof RESOURCES];
    if (name !== undefined) {
      waiting[name] = (waiting[name] ?? 0) + 1;
    }
  }
  const { documents } = await snapshot();
  return {
    memory: {
      heap: heapUsed,
      outside: Math.max(external, arrayBuffers),
      process: rss,
      pages: numberIn(heaps, 'usedSize'),
      drawing: sum(drawingBytes()),
    },
    counts: {
      'blamed documents': documents.length,
      'open documents': vscode.workspace.textDocuments.length,
      ...waiting,
      'open pages': pages.length,
      'nodes in pages': numberIn(pages, 'nodes'),
      'listeners in pages': numberIn(pages, 'jsEventListeners'),
      'documents in pages': numberIn(pages, 'documents'),
      ...(await countNodes(pagePort, pages)),
    },
  };
}
