import * as path from 'node:path';
import { defineConfig } from 'vitest/config';
import { TEST_LIMITS } from './scripts/test-limits/limits';
import { createFailureReport } from './scripts/test-report/createFailureReport';
import { createLeftOutReport } from './scripts/test-report/createLeftOutReport';
import { LEFT_TO_DEVELOPERS } from './scripts/test-scope/leftToDevelopers';

/** Set by the checks on GitHub (`.github/workflows/verify.yml`); without it every test runs. */
const isEssential = process.env.PLUMBLINE_TESTS === 'essential';
const at = (file: string) => path.join(__dirname, file);

/**
 * The tests of one part of the repository. Each has these settings itself: with `extends`, Vitest would look for the files of the
 * whole run inside of the package.
 * @param folder - Where its tests run, as if they were started there.
 */
const project = (
  name: keyof typeof LEFT_TO_DEVELOPERS,
  folder: string,
  include: string,
  exclude: readonly string[] = [],
) => ({
  test: {
    ...{ name, root: at(folder), include: [include], globals: true },
    exclude: [
      ...['**/node_modules/**', ...exclude],
      ...(isEssential ? LEFT_TO_DEVELOPERS[name] : []),
    ],
    env: { PLUMBLINE_TEST_PACKAGE: at(folder) },
    // Many tests start real git processes, which a busy machine delays.
    testTimeout: TEST_LIMITS.test,
    // What prepares a test starts as many of them, and would have ten seconds without this.
    hookTimeout: TEST_LIMITS.test,
    expect: { poll: { timeout: TEST_LIMITS.wait } },
    setupFiles: [
      at('scripts/test-folder/startInPackage.ts'),
      at('scripts/test-limits/setUpWaits.ts'),
    ],
  },
});

export default defineConfig({
  test: {
    // One run for all packages, so that they share these two: a run leaves the other cores of the developer's machine alone. The
    // git processes that tests start come on top.
    maxWorkers: 2,
    minWorkers: 1,
    globalSetup: [
      'scripts/test-folder/setUpTestFolder.ts',
      'scripts/test-folder/setUpTestGit.ts',
    ],
    reporters: [
      'default',
      createFailureReport('out/failed-tests'),
      createLeftOutReport((line) => console.log(line)),
    ],
    projects: [
      project('tools', 'packages/tools', 'src/**/__tests__/**/*.test.ts'),
      project('features', 'packages/features', 'src/**/__tests__/**/*.test.ts'),
      project('cli', 'apps/cli', 'src/**/__tests__/**/*.test.ts'),
      project(
        'vscode',
        'apps/vscode',
        '{src,scripts}/**/__tests__/**/*.test.ts',
        ['src/__tests__/extension/**'],
      ),
      project('repository', '.', 'scripts/**/__tests__/**/*.test.ts'),
    ],
  },
});
