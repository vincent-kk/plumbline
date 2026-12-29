import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';

/**
 * Adds many commits without a file to `main` in one call.
 * @param titleOf - Gives the title of each, by its place from 0.
 */
export function addCommits(
  repository: TestRepository,
  count: number,
  titleOf: (at: number) => string,
): void {
  const head = repository.run(['rev-parse', '-q', '--verify', 'HEAD'], {
    allowFail: true,
  });
  const commits = Array.from({ length: count }, (_, at) => {
    const title = titleOf(at);
    const from = head.stdout.toString().trim();
    return [
      'commit refs/heads/main',
      `committer A <a@x.invalid> ${1_700_000_000 + at} +0000`,
      `data ${Buffer.byteLength(title)}`,
      ...[title, at === 0 && from !== '' ? `from ${from}\n` : ''],
    ].join('\n');
  });
  repository.run(['fast-import', '--quiet'], { input: commits.join('\n') });
}
