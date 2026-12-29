import { REF_FOLDER } from '#core/features/graph/data/constants/refFolders';
import type {
  GraphLocalBranch,
  GraphRemoteBranch,
} from '#core/features/graph/data/types/graphRefs';
import type { RefRow } from '#core/features/graph/data/types/refRow';

/** The rows of a folder that are references of their own, not other names of one. */
const within = (rows: readonly RefRow[], folder: string) =>
  rows.filter(({ ref, symref }) => ref.startsWith(folder) && symref === '');

/** The remote of a branch that follows another one of this repository. */
const HERE = '.';

/** Gives what a remote has under the name that a branch follows; nothing when git does not know a remote for it. */
const thereOf = ({ upstreamRemote: remote, upstreamThere: ref }: RefRow) =>
  remote === '' || remote === HERE || ref === ''
    ? {}
    : { there: { remote, ref } };

/** Gives the local branches among the rows. */
export function localBranchesOf(rows: readonly RefRow[]): GraphLocalBranch[] {
  return within(rows, REF_FOLDER.branches).map((row) => {
    const { ref, id, upstream, worktree, isHead } = row;
    const isElsewhere = worktree !== '' && isHead !== '*';
    // Two remotes, or two names of one, can be fetched into one folder, so the name here alone does not tell the place.
    const isPushPlace =
      row.push === upstream &&
      row.pushRemote === row.upstreamRemote &&
      ['', row.upstreamThere].includes(row.pushThere);
    return {
      ref,
      name: ref.slice(REF_FOLDER.branches.length),
      commit: id,
      committedAt: Number(row.committedAt),
      ...(upstream !== '' && {
        upstream: {
          ...{ ref: upstream, ...thereOf(row) },
          ...(isPushPlace && { isPushPlace }),
        },
      }),
      ...(isElsewhere && { otherWorktree: worktree }),
    };
  });
}

/**
 * Gives the remote-tracking branches among the rows, without a reference to anything but a commit,
 * which a fetch of tags into that folder makes.
 * @param remotes - The names of the remotes; a branch of a remote that is no longer among them
 *   gets the first part of its name, and one outside the folder of any remote gets ''.
 */
export function remoteBranchesOf(
  rows: readonly RefRow[],
  remotes: readonly string[],
): GraphRemoteBranch[] {
  const longestFirst = [...remotes].sort((a, b) => b.length - a.length);
  const branches = within(rows, REF_FOLDER.remoteBranches);
  return branches
    .filter(({ type }) => type === 'commit')
    .map((row) => {
      const { ref, id, committedAt } = row;
      const path = ref.slice(REF_FOLDER.remoteBranches.length);
      const remote =
        longestFirst.find((one) => path.startsWith(`${one}/`)) ??
        path.slice(0, Math.max(path.indexOf('/'), 0));
      const name = remote === '' ? path : path.slice(remote.length + 1);
      return {
        ref,
        name,
        commit: id,
        committedAt: Number(committedAt),
        remote,
      };
    });
}
