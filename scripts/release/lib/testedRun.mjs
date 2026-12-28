/**
 * Judges a run of the checks for the commit of a release. One that left out the tests, as for a commit with nothing but documents,
 * says nothing of the code.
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
  const hasTests = ['Tests ', 'Window tests '].every((kind) =>
    jobs.some(
      (job) => job.name.startsWith(kind) && job.conclusion === 'success',
    ),
  );
  return hasTests ? undefined : 'The checks left out the tests.';
}
