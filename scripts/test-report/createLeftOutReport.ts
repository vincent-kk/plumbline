// Vitest calls what this gives at the end of a run (vitest.config.ts, "reporters").
import type { Reporter } from 'vitest/node';

/** What `leaveOut` of the tests' helpers writes behind the name of a test, or of the group around it. */
const REASON = / \[left out: (.+?)\]/;

/**
 * Makes a reporter that says how many tests were left out, and why, so that a run that passes is not taken for one of all
 * tests. The reason is that of `needs`, or the one that a test gave to its own `skip`.
 * @param say - Gets one line for each reason; nothing when no test was left out.
 */
export function createLeftOutReport(say: (line: string) => void): Reporter {
  return {
    onTestRunEnd: (modules) => {
      const reasons = modules
        .flatMap(({ children }) => [...children.allTests('skipped')])
        .flatMap((test) => {
          const result = test.result();
          const note = result.state === 'skipped' ? result.note : undefined;
          return note ?? REASON.exec(test.fullName)?.[1] ?? [];
        });
      const counts = Map.groupBy(reasons, (reason) => reason);
      for (const [reason, { length }] of counts) {
        say(`Left out ${length} ${length === 1 ? 'test' : 'tests'}: ${reason}`);
      }
    },
  };
}
