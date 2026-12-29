import type { GraphRefs } from '@plumbline/core/features/graph/data';
import { REF_FOLDER } from '@plumbline/core/features/graph/data';
import type { HostMessage, ListedBranch } from '../../types/hostMessage';

type Branches = Extract<HostMessage, { kind: 'branches' }>;

/** Tells the page all branches to choose from. */
export interface BranchesTeller {
  onFound(refs: GraphRefs): void;
  /** What was told last. */
  told(): Branches | undefined;
  tellAgain(): void;
}

/** Makes the list of all of them. */
function branchesOf({ branches, head, remoteBranches }: GraphRefs): Branches {
  const local = branches.map(
    ({ commit, name, otherWorktree, ref, upstream }): ListedBranch => ({
      ...{ ref, name, commit },
      ...(upstream && { upstream: upstream.ref }),
      ...(otherWorktree !== undefined && { otherWorktree }),
    }),
  );
  const remote = remoteBranches.map(
    ({ commit, name, ref, remote: of }): ListedBranch => ({
      ...{ ref, name, commit, remote: of },
    }),
  );
  return {
    kind: 'branches',
    ...(head.kind === 'branch' && { current: REF_FOLDER.branches + head.name }),
    branches: [...local, ...remote],
  };
}

/**
 * Creates it. They are told apart from the references that the graph names: these are told at every choice, by which no
 * branch comes or goes, and there can be thousands.
 */
export function createBranchesTeller(
  post: (message: HostMessage) => void,
): BranchesTeller {
  let told: Branches | undefined;
  return {
    onFound: (refs) => {
      const next = branchesOf(refs);
      if (JSON.stringify(next) !== JSON.stringify(told)) {
        told = next;
        post(next);
      }
    },
    told: () => told,
    tellAgain: () => {
      if (told !== undefined) {
        post(told);
      }
    },
  };
}
