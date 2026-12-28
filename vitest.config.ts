import * as path from 'node:path';
import { defineConfig } from 'vitest/config';
import { TEST_LIMITS } from './scripts/test-limits/limits';
import { createFailureReport } from './scripts/test-report/createFailureReport';
import { createLeftOutReport } from './scripts/test-report/createLeftOutReport';
import tsconfig from './tsconfig.json';

/** The aliases of tsconfig.json, which is their one home; Vite does not read them itself. */
const alias = Object.entries(tsconfig.compilerOptions.paths).map(
  ([name, [folder]]) => ({
    find: name.replace('*', ''),
    replacement: `${path.resolve(__dirname, folder.replace('*', ''))}/`,
  }),
);

export default defineConfig({
  resolve: { alias },
  test: {
    include: ['{src,scripts}/**/__tests__/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'src/__tests__/extension'],
    globals: true,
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
    expect: { poll: { timeout: TEST_LIMITS.wait } },
    setupFiles: ['scripts/test-limits/setUpWaits.ts'],
  },
});
