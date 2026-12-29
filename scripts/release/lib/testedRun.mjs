/** What the jobs with the tests are named by, for each system that users have. */
const TESTS = ['ubuntu', 'macos', 'windows'].flatMap((system) =>
  ['unit', 'window'].map((kind) => ({ system, kind })),
);

/**
 * Judges a run of the checks for the commit of a release. One that left out tests, as for a pull request or for what a change cannot
 * break, says nothing of the rest: its jobs have other names (`ci/plan/jobsFor.mjs`), or are not there.
 * @param {{ conclusion: string, jobs: readonly { name: string, conclusion: string }[] }} run
 * @returns Why it is not enough, and nothing when it is.
 */
export function testedRun({ conclusion, jobs }) {
  if (conclusion !== 'success') {
    const failed = jobs.filter(
      (job) => !['success', 'skipped'].includes(job.conclusion),
    );
    return `The checks did not pass: ${failed.map(({ name }) => name).join(', ') || conclusion}.`;
  }
  const missing = TESTS.filter(
    ({ system, kind }) =>
      !jobs.some(
        ({ name, conclusion: end }) =>
          name.startsWith(`Tests on ${system}`) &&
          name.includes(`(${kind}`) &&
          end === 'success',
      ),
  ).map(({ system, kind }) => `${kind} tests on ${system}`);
  return missing.length === 0
    ? undefined
    : `The checks left out: ${missing.join(', ')}.`;
}
