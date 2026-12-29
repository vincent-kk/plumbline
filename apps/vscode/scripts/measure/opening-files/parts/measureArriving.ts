import { performance } from 'node:perf_hooks';
import { shownTable } from '#vscode/features/blame/lib/rules/shownTable';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import { spread } from '../spread';
import { madeUpTable } from './madeUpTable';

/** How often a drawing looks at the table. */
const LOOKS = 8;
const DRAWINGS = 25;

/** Measures the looks of a drawing at a blame of which a part has arrived. */
export function measureArriving(): void {
  for (const lines of [5000, 100_000]) {
    const { groups } = madeUpTable(lines, 500);
    // git tells the newest commits first, wherever their lines are.
    const mixed = groups
      .map((group, at) => ({ group, order: (at * 7919) % groups.length }))
      .sort((one, other) => one.order - other.order)
      .map(({ group }) => group);
    const record: DocumentRecord = {
      ...{ generation: 0, shownAt: 0, arrived: [], arrivedLineCount: lines },
    };
    const times: number[] = [];
    const step = Math.ceil(mixed.length / DRAWINGS);
    for (let at = 0; at < mixed.length; at += step) {
      record.arrived?.push(...mixed.slice(at, at + step));
      const started = performance.now();
      for (let look = 0; look < LOOKS; look++) {
        shownTable(record, false);
      }
      times.push(performance.now() - started);
    }
    console.log(`ARRIVING groups=${mixed.length} ${spread(times)}`);
  }
}
