import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Worktree,
} from '#core/tools/git';

/** Lists what the index has, and what it lacks and git does not ignore. */
const KNOWN_OR_NEW = ['--cached', '--others', '--exclude-standard'];

/**
 * Tells whether a file that git finds no history for is still to be committed: it is staged, or git neither tracks nor ignores it.
 * A file that `HEAD` has is in the index too, so this is asked only when no commit has the file.
 * @returns Not either when git fails.
 */
export async function isToBeCommitted(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  path: Uint8Array,
  signal?: AbortSignal,
): Promise<boolean> {
  const name = Buffer.from(path).toString('utf8');
  const args = [...KNOWN_OR_NEW, GIT_OPTION.beforePaths, name];
  const listed = await runner.run(wt, [GIT_SUBCOMMAND.lsFiles, ...args], {
    ...{ background: true, signal },
  });
  return listed.ok && listed.value.length > 0;
}
