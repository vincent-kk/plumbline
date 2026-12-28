/** What the names of the jobs with the tests begin with, one for each system that users have. */
const TESTS = ['ubuntu', 'macos', 'windows'].map(
  (system) => `Tests on ${system}`,
);

/**
 * Judges a run of the checks for the commit of a release. One that left out the tests of a system, as for a commit with
 * nothing but documents or for a pull request, says nothing of the code there.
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
    (name) =>
      !jobs.some(
        (job) => job.name.startsWith(name) && job.conclusion === 'success',
      ),
  );
  return missing.length === 0
    ? undefined
    : `The checks left out: ${missing.join(', ')}.`;
}
