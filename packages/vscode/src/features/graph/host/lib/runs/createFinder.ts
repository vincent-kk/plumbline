import type { GraphRefs } from '@plumbline/core/features/graph/data';
import { HOST_REFUSAL } from '../../constants/refusals';
import type { HostRefusal, ListedBranch } from '../../types/hostMessage';
import type { AskedRow } from '../../types/pageInput';
import type { HeldGraph } from '../graph/createHeldGraph';
import type { GoneBranches } from './learnGone';

/** What the page was told last, by which alone it may name things. */
export interface Told {
  /** The graph that the page shows; missing until there is one. */
  readonly graph?: HeldGraph | undefined;
  readonly refs: Pick<GraphRefs, 'branches' | 'remoteBranches' | 'tags'>;
  /** All branches to choose from, also those that the filters keep out of `refs`. */
  readonly listed?: readonly Pick<ListedBranch, 'name' | 'ref' | 'remote'>[];
  readonly remotes: readonly string[];
  /** The branches that their remotes have no more, as the end of a run told them. */
  readonly gone?: GoneBranches;
}

const TAG = 'refs/tags/';

/** Ends the reading of an input that names something else than what was told. */
export class NotTold extends Error {
  constructor(readonly reason: HostRefusal) {
    super(reason);
  }
}

const refuse = (): never => {
  throw new NotTold(HOST_REFUSAL.notShown);
};

const stale = (): never => {
  throw new NotTold(HOST_REFUSAL.staleGraph);
};

/**
 * Finds what an input names. Each function throws `NotTold` for what the page was not told.
 * @param count - That of the graph which the rows are of.
 */
export const createFinder = (
  { gone, graph, listed = [], refs, remotes }: Told,
  count: number,
) => {
  const rowOf = ({ row, commit }: AskedRow) => {
    if (graph === undefined) {
      return refuse();
    }
    const held = graph.count === count ? graph.row(row) : stale();
    if (held === undefined) {
      return refuse();
    }
    if (held.commit !== commit) {
      return stale();
    }
    return held;
  };
  const localBranch = (ref: string) =>
    refs.branches.find((branch) => branch.ref === ref)?.name;
  const tag = (ref: string) =>
    refs.tags.find(({ name }) => TAG + name === ref)?.name;
  const remoteBranch = (ref: string) =>
    refs.remoteBranches.find((branch) => branch.ref === ref)?.ref;
  return {
    /** The commit of a row that is none of the stash. */
    commit: (asked: AskedRow) => {
      const { commit, isStash } = rowOf(asked);
      return isStash ? refuse() : commit;
    },
    stash: (asked: AskedRow) => {
      const { commit, isStash } = rowOf(asked);
      return isStash ? commit : refuse();
    },
    /** The short name of a local branch. */
    branch: (ref: string) => localBranch(ref) ?? refuse(),
    /** The short name of a local branch, also of one that the filters hide: the name of a remote one leads to it. */
    anyBranch: (ref: string) =>
      localBranch(ref) ??
      listed.find((one) => one.remote === undefined && one.ref === ref)?.name ??
      refuse(),
    remoteBranch: (ref: string) => remoteBranch(ref) ?? refuse(),
    /** The commit of a branch that its remote has no more. The filters can hide the name, so it is not looked for in `refs`. */
    gone: (ref: string, commit: string) => {
      const held = gone?.get(ref) ?? refuse();
      return held === commit ? held : stale();
    },
    tag: (ref: string) => tag(ref) ?? refuse(),
    /** The whole name of a branch or a tag. */
    any: (ref: string) =>
      (localBranch(ref) ?? tag(ref) ?? remoteBranch(ref)) === undefined
        ? refuse()
        : ref,
    remote: (name: string) => (remotes.includes(name) ? name : refuse()),
  };
};

export type Finder = ReturnType<typeof createFinder>;
