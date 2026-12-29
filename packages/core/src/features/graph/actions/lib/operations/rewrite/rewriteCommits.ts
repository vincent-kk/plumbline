import { REF_FOLDER } from '#core/features/graph/data';
import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { headCommit } from '../../facts/headCommit';
import { isTrue } from '../../facts/isTrue';
import { joinedMessage } from '../../rewrite/joinedMessage';
import { makeCommits } from '../../rewrite/makeCommits';
import { orderPlan } from '../../rewrite/orderPlan';
import { readPlanned } from '../../rewrite/readPlanned';
import { requireSame } from '../../rewrite/requireSame';
import type { RewriteMemory } from '../../rewrite/rewriteMemory';

/** The hooks that a rebase or a commit starts in a terminal. */
const HOOKS = [
  ...['pre-commit', 'prepare-commit-msg', 'commit-msg', 'post-commit'],
  ...['pre-rebase', 'post-rewrite'],
];
/** What the reflog says of the branch. */
const REASON = 'rewrite: join or reorder commits';
const countOf = (groups: readonly { readonly commits: readonly string[] }[]) =>
  groups.reduce((sum, { commits }) => sum + commits.length, 0);

/**
 * Joins and reorders the last commits of the present branch. All new commits are made as objects
 * first. The branch moves in one step at the end, and only when the files are the same, so neither
 * the index nor any file is touched.
 */
export const rewriteCommits = (
  memory: RewriteMemory,
): OperationSpec<'rewrite'> => ({
  needsRest: true,
  canConflict: false,
  facts: async (read, { plan }) => {
    const chain = await read.newest(countOf(plan.groups));
    const present = chain.map(({ commit }) => commit).toReversed();
    const { groups, kept } = orderPlan(plan, present);
    const again = present.slice(kept);
    const [pushed, stored, signs, skippedHooks] = await Promise.all([
      ...([read.onRemotes(again.toReversed())] as const),
      ...([read.rawCommits(again), read.setting('commit.gpgSign')] as const),
      read.hooks(HOOKS),
    ]);
    const byId = new Map(stored.map((one) => [one.commit, one]));
    const messages = groups.map(({ commits }) =>
      joinedMessage(commits.flatMap((id) => byId.get(id) ?? [])),
    );
    const isSigned = isTrue(signs);
    const losingSignature = stored
      .filter(({ hasSignature }) => hasSignature && !isSigned)
      .map(({ commit }) => commit);
    return {
      pushed,
      ...{ messages, isSigned, losingSignature, skippedHooks },
    };
  },
  run: async (steps, { input: { plan }, facts: { head, isSigned } }) => {
    if (head.kind !== 'branch') {
      return refuse('detached-head');
    }
    const before = headCommit(head);
    const { groups, commits, base } = await readPlanned(steps, plan, before);
    const result = await makeCommits(steps, groups, commits, base, isSigned);
    if (result.tree !== commits.get(before)?.tree) {
      refuse('files-differ');
    }
    await requireSame(steps, result.made);
    const ref = `${REF_FOLDER.branches}${head.name}`;
    const { tip: after, dropped } = result;
    const move = { form: 'move-branch', ref, to: after, from: before } as const;
    try {
      await steps.run('local', { ...move, reason: REASON });
    } finally {
      // The branch has moved also when only a hook after that failed or was stopped.
      if ((await steps.head()) === after) {
        const hasJoined = plan.groups.some(
          ({ commits: { length } }) => length > 1,
        );
        memory.set(steps.commonDir, { ref, before, after, hasJoined });
      }
    }
    return { before, after, dropped };
  },
});
