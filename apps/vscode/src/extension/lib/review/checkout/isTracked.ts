import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
} from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** Gives what stands for the `*` of a pattern in a name, or nothing when the name is another one. */
const matchOf = (pattern: string, name: string): string | undefined => {
  const [before = '', after] = pattern.split('*');
  if (after === undefined) {
    return pattern === name ? '' : undefined;
  }
  const isLong = name.length >= before.length + after.length;
  const isMatch = name.startsWith(before) && name.endsWith(after);
  return isLong && isMatch
    ? name.slice(before.length, name.length - after.length)
    : undefined;
};

/**
 * Tells whether a fetch of a remote brings one of its branches to its remote-tracking branch. Without that the latter can be
 * there and old, as in a clone of a single branch, and git refuses to follow it.
 * @param branch - The short name of the branch on the remote.
 * @param ref - The whole name of the remote-tracking branch.
 */
export async function isTracked(
  runner: GitRunner,
  wt: RepoWorktree,
  remote: string,
  branch: string,
  ref: string,
): Promise<boolean> {
  const read = await runner.run(
    wt,
    [
      ...[GIT_SUBCOMMAND.config, GIT_OPTION.configGetAll],
      `remote.${remote}.fetch`,
    ],
    { background: true },
  );
  const specs = read.ok ? Buffer.from(read.value).toString().split('\n') : [];
  const source = `refs/heads/${branch}`;
  return (
    specs.some((spec) => {
      const [from = '', to = ''] = spec.replace(/^\+/, '').split(':');
      const middle = matchOf(from, source);
      return middle !== undefined && to.replace('*', () => middle) === ref;
    }) &&
    // One that begins so leaves branches out, wherever it stands.
    !specs.some(
      (spec) =>
        spec.startsWith('^') && matchOf(spec.slice(1), source) !== undefined,
    )
  );
}
