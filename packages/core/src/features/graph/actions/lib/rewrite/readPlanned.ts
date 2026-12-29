import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import type { ReplayedCommit } from '#core/features/graph/actions/types/rawCommit';
import type {
  CommitGroup,
  RewritePlan,
} from '#core/features/graph/actions/types/rewritePlan';
import type { Sha } from '#core/tools/git';
import { orderPlan } from './orderPlan';

/** The files of an empty repository, by the length of an id. */
const NO_FILES: Readonly<Record<number, string>> = {
  40: '4b825dc642cb6eb9a060e54bf8d69288fbee4904',
  64: '6ef19b41225c5369f1c104d45d8d85efa9b057b53b14b4b9b939dd74decc5321',
};

/** What a rewrite works with. */
export interface PlannedCommits {
  /** The groups that make new commits. */
  readonly groups: readonly CommitGroup[];
  readonly commits: ReadonlyMap<Sha, ReplayedCommit>;
  /** Where they begin; without a commit when the first of all is among them. */
  readonly base: { readonly commit?: Sha; readonly tree: Sha };
}

/**
 * Reads the commits of a plan with the files each was made on.
 * @param tip - The end of the branch.
 */
export async function readPlanned(
  steps: Pick<StepRunner, 'rawCommits'>,
  plan: RewritePlan,
  tip: Sha,
): Promise<PlannedCommits> {
  const noFiles = NO_FILES[tip.length] ?? '';
  const ids = plan.groups.flatMap(({ commits }) => commits);
  const stored = new Map(
    (await steps.rawCommits(ids)).map((one) => [one.commit, one]),
  );
  const present: Sha[] = [];
  for (let at: Sha | undefined = tip; at !== undefined && stored.has(at);) {
    present.unshift(at);
    at = stored.get(at)?.parents[0];
  }
  const { groups, kept } = orderPlan(plan, present);
  const before = stored.get(present[0] ?? '')?.parents[0];
  const [below] = before === undefined ? [] : await steps.rawCommits([before]);
  const treeOf = (id: Sha | undefined) =>
    id === undefined
      ? noFiles
      : (stored.get(id)?.tree ??
        (id === before ? below?.tree : undefined) ??
        '');
  const commits = new Map(
    [...stored].map(([id, one]) => [
      id,
      { ...one, parentTree: treeOf(one.parents[0]) },
    ]),
  );
  const base = kept === 0 ? before : present[kept - 1];
  return {
    ...{ groups, commits },
    base: { ...(base !== undefined && { commit: base }), tree: treeOf(base) },
  };
}
