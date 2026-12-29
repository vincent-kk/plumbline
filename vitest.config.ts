import * as path from 'node:path';
import { defineConfig } from 'vitest/config';
import { TEST_LIMITS } from './scripts/test-limits/limits';
import { createFailureReport } from './scripts/test-report/createFailureReport';
import { createLeftOutReport } from './scripts/test-report/createLeftOutReport';
import { LEFT_TO_DEVELOPERS } from './scripts/test-scope/leftToDevelopers';
import tsconfig from './tsconfig.json';

/** The aliases of tsconfig.json, which is their one home; Vite does not read them itself. */
const alias = Object.entries(tsconfig.compilerOptions.paths).map(
  ([name, [folder]]) => ({
    find: name.replace('*', ''),
    replacement: `${path.resolve(__dirname, folder.replace('*', ''))}/`,
  }),
);

/** Set by the checks on GitHub (`.github/workflows/verify.yml`); without it every test runs. */
const isEssential = process.env.PLUMBLINE_TESTS === 'essential';

export default defineConfig({
  resolve: { alias },
  test: {
    include: ['{src,scripts}/**/__tests__/**/*.test.ts'],
    exclude: [
      ...['node_modules', 'dist', 'src/__tests__/extension'],
      ...(isEssential ? LEFT_TO_DEVELOPERS : []),
    ],
    globals: true,
    // A run leaves the other cores of the developer's machine alone. The git processes that tests start come on top.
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
    // Many tests start real git processes, which a busy machine delays.
    testTimeout: TEST_LIMITS.test,
    // What prepares a test starts as many of them, and would have ten seconds without this.
    hookTimeout: TEST_LIMITS.test,
    expect: { poll: { timeout: TEST_LIMITS.wait } },
    setupFiles: ['scripts/test-limits/setUpWaits.ts'],
  },
});
