import {
  GIT_SUBCOMMAND,
  type GitError,
  type Result,
  type Sha,
} from '#core/tools/git';
import { WALKED_COMMITS_MAX } from '../../constants/sideWalk';
import type { Ask, Lineage } from '../../types/sideWalk';

/**
 * Reads the parents of all commits that lead to one, in the order in which `log` goes through them.
 * @returns At most `WALKED_COMMITS_MAX` commits, and whether there were more.
 */
export async function readLineages(
  ask: Ask,
  head: Sha,
): Promise<Result<{ lineages: readonly Lineage[]; isCut: boolean }, GitError>> {
  const most = `--max-count=${WALKED_COMMITS_MAX + 1}`;
  const read = await ask([GIT_SUBCOMMAND.revList, '--parents', most, head]);
  if (!read.ok) {
    return read;
  }
  const lines = Buffer.from(read.value).toString('latin1').split('\n');
  const lineages = lines.flatMap((line): Lineage[] => {
    const [commit = '', ...parents] = line.split(' ');
    return commit === '' ? [] : [[commit, ...parents]];
  });
  const isCut = lineages.length > WALKED_COMMITS_MAX;
  return {
    ok: true,
    value: { lineages: lineages.slice(0, WALKED_COMMITS_MAX), isCut },
  };
}
