// Vitest runs this before each file of tests (vitest.config.ts, "setupFiles"). The tests of all packages share one run, which begins
// at the top of the repository, while a test and the programs it starts name their files from their own package.
const folder = process.env.PLUMBLINE_TEST_PACKAGE;
if (folder !== undefined) {
  process.chdir(folder);
}
