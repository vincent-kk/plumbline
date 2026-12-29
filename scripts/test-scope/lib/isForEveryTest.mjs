/** Files and folders on which the run of every test rests, while no test imports them. */
const SHARED = [
  ...['.github/actions/', '.github/workflows/verify.yml'],
  ...['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.base.json'],
  ...['scripts/ci/plan', 'scripts/test-folder/', 'scripts/test-limits/'],
  ...['scripts/test-scope/', 'vitest.config.ts'],
];

/**
 * Tells whether a change of a file can break any test at all. The `package.json` at the top is none of them, since most of its changes
 * are of scripts: another version of Node there is tried by hand or by the next release.
 * @param {string} file - From the top of the repository.
 */
export const isForEveryTest = (file) =>
  SHARED.some((one) => file.startsWith(one)) && !file.includes('/__tests__/');
