import { HEAD_REF, REF_FOLDER } from '../../constants/refFolders';
import type {
  ChosenRefs,
  GraphBranch,
  GraphRefs,
  RefChoice,
} from '../../types/graphRefs';

const SECONDS_PER_DAY = 86_400;

/** Leaves the references that no field of the choice hides; the present branch always stays. */
function withoutHidden(
  refs: GraphRefs,
  choice: RefChoice,
  nowSeconds: number,
): GraphRefs {
  const { head } = refs;
  const present =
    head.kind === 'branch' ? REF_FOLDER.branches + head.name : undefined;
  const { inactiveDays = Infinity, hiddenRemotes = [] } = choice;
  const oldest = nowSeconds - inactiveDays * SECONDS_PER_DAY;
  const isActive = ({ committedAt }: GraphBranch) => committedAt >= oldest;
  return {
    head,
    branches: refs.branches.filter(
      (branch) =>
        branch.ref === present ||
        (choice.hidesLocalBranches !== true && isActive(branch)),
    ),
    remoteBranches: refs.remoteBranches.filter(
      (branch) =>
        choice.hidesRemoteBranches !== true &&
        !hiddenRemotes.includes(branch.remote) &&
        isActive(branch),
    ),
    tags: choice.hidesTags === true ? [] : refs.tags,
    stashes: choice.hidesStashes === true ? [] : refs.stashes,
    unreadable: refs.unreadable,
  };
}

/**
 * Applies the user's choice to the references. Picked branches are shown alone. One that is gone,
 * as after it was renamed, is left out and told; when all of them are, the graph is as without
 * a pick, since an empty one would look like an empty repository.
 * @param nowSeconds - The present in Unix seconds, from which the age of a branch is counted.
 */
export function chooseRefs(
  refs: GraphRefs,
  choice: RefChoice,
  nowSeconds: number,
): ChosenRefs {
  const picked = new Set(choice.onlyBranches);
  const isPicked = ({ ref }: GraphBranch) => picked.has(ref);
  const only = {
    branches: refs.branches.filter(isPicked),
    remoteBranches: refs.remoteBranches.filter(isPicked),
  };
  const found = [...only.branches, ...only.remoteBranches];
  const known = new Set(found.map(({ ref }) => ref));
  const missing = [...picked].filter((ref) => !known.has(ref));
  if (found.length > 0) {
    const tags = choice.hidesTags === true ? [] : refs.tags;
    const starts = [...new Set(found.map(({ commit }) => commit))];
    return { refs: { ...refs, ...only, tags, stashes: [] }, starts, missing };
  }
  const left = withoutHidden(refs, choice, nowSeconds);
  const { head, branches, remoteBranches, tags, stashes } = left;
  const isLost = left.unreadable.includes(HEAD_REF);
  const commits = [
    ...(head.kind === 'unborn' || isLost ? [] : [head]),
    ...[...branches, ...remoteBranches, ...tags, ...stashes],
  ].map(({ commit }) => commit);
  return { refs: left, starts: [...new Set(commits)], missing };
}
