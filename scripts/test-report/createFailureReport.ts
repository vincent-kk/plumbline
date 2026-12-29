// Vitest calls what this gives at the end of a run (vitest.config.ts, "reporters").
import type { Reporter, TestModule } from 'vitest/node';
import { writeReport } from '@plumbline/tools/src/__tests__/helpers/writeReport';

/** The names of a module's failed tests with their messages, and what failed outside of them. */
const failuresOf = (module: TestModule): string[] => [
  ...module.errors().map(({ message }) => `${module.moduleId}\n  ${message}`),
  ...[...module.children.allTests('failed')].map(
    (test) =>
      `${module.moduleId} > ${test.fullName}\n${(test.result().errors ?? [])
        .map(({ message }) => `  ${message}`)
        .join('\n')}`,
  ),
];

/**
 * Makes a reporter that writes a file for each run with a failure, so that the name of a test
 * that fails only sometimes outlives the terminal. A run without one writes and deletes nothing.
 * @param folder - Where the reports go; it is made when needed.
 */
export function createFailureReport(folder: string): Reporter {
  return {
    onTestRunEnd: (modules, errors) => {
      const failures = [
        ...modules.flatMap(failuresOf),
        ...errors.map(({ message }) => `outside of a test\n  ${message}`),
      ];
      if (failures.length > 0) {
        writeReport(folder, '.txt', `${failures.join('\n\n')}\n`);
      }
    },
  };
}
