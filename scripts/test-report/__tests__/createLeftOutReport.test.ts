import { describe, expect, it, vi } from 'vitest';
import type { TestModule } from 'vitest/node';
import { leaveOut } from '@plumbline/tools/src/__tests__/helpers/leaveOut';
import { createLeftOutReport } from '../createLeftOutReport';

/** The name of a test as the one way to leave it out makes it. */
const nameOf = (name: string, reason: string) => {
  const skip = vi.fn();
  leaveOut(skip as unknown as typeof it, reason)(name, () => undefined);
  return String(skip.mock.calls[0]?.[0]);
};

describe('the report of tests that were left out', () => {
  it('counts them by their reasons, those of a group too, and no other', () => {
    const names = [
      [nameOf('opens', 'no door'), 'closes', nameOf('looks', 'no window')],
      [`${nameOf('a house', 'no door')} > has a roof`, 'draws'],
    ];
    const notes: Readonly<Record<string, string>> = { draws: 'no browser' };
    const modules = names.map((all) => ({
      children: {
        allTests: (state: string) =>
          state === 'skipped'
            ? all.map((fullName) => ({
                fullName,
                result: () => ({ state, note: notes[fullName] }),
              }))
            : [],
      },
    })) as unknown as TestModule[];
    const said: string[] = [];
    const report = createLeftOutReport((line) => said.push(line));
    void report.onTestRunEnd?.(modules, [], 'passed');
    expect(said).toEqual([
      'Left out 2 tests: no door',
      'Left out 1 test: no window',
      'Left out 1 test: no browser',
    ]);
  });
});
