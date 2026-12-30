import type { OperationSpec } from '#features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { Unfinished } from '../../engine/runEnds';
import { fetchedCommit } from '../../facts/fetchedCommit';
import { followedBy } from '../../facts/followedBy';
import { headCommit } from '../../facts/headCommit';
import { localBranch } from '../../facts/localBranch';
import { mergedName } from '../../facts/mergedName';
import { publicAddress } from '../../facts/publicAddress';
import { needsWay, pullWay } from '../../facts/pullWay';
import { moved } from '../../facts/moved';
import { goneBranch } from './parts/goneBranch';

/** What a user types for all of it. */
const PULL = ['git', 'pull'];

/** Fetches, and then merges or rebases exactly the commit that came. It is one command in a terminal;
 * two calls here let the first be cancelled and never the second. */
export const pullBranch: OperationSpec<'pull'> = {
  needsRest: true,
  canConflict: true,
  facts: async (read) => {
    const refs = await read.refs();
    const { head } = refs;
    const commit = headCommit(head);
    if (head.kind !== 'branch') {
      return refuse('detached-head');
    }
    const branch = `branch.${head.name}`;
    const from = followedBy(refs, localBranch(refs, head.name));
    const followed = await read.setting(`${branch}.merge`);
    if (from === undefined) {
      return refuse(followed.length > 0 ? 'upstream-not-kept' : 'no-upstream');
    }
    const [own, all, fastForward, address, forkPoint] = await Promise.all([
      ...([read.setting(`${branch}.rebase`)] as const),
      ...([read.setting('pull.rebase'), read.setting('pull.ff')] as const),
      ...([read.addressOf(from.remote), read.forkPoint(from.ref)] as const),
    ]);
    const rebase = own.at(-1) ?? all.at(-1);
    const settings = {
      ...(rebase !== undefined && {
        rebase,
        rebaseFrom: own.length > 0 ? ('branch' as const) : ('pull' as const),
      }),
      ...(fastForward.length > 0 && { fastForward: fastForward.at(-1) }),
      ...(followed.length > 1 && { followsSeveral: true as const }),
    };
    const distance = await read.distance(commit, from.commit);
    const isAsked = needsWay(settings);
    return {
      ...distance,
      ...{ from, address: publicAddress(address), settings },
      needsWay: isAsked,
      mayMerge: isAsked || pullWay(settings, undefined).kind === 'merge',
      ...(forkPoint !== undefined && { forkPoint }),
      changes: await read.changes(),
    };
  },
  run: async (steps, { facts, choice }) => {
    const { head, from, settings, address, forkPoint } = facts;
    const before = headCommit(head);
    const way = pullWay(settings, choice.way);
    if (way.kind === 'terminal' || settings.followsSeveral) {
      return steps.handOver(PULL);
    }
    const { ref, remote } = from;
    const stdout = await steps.run(
      ...(['remote', { form: 'fetch-told', remote }, PULL] as const),
    );
    // Another program may have fetched since, so FETCH_HEAD is not read.
    const commit = fetchedCommit(stdout, ref);
    if (commit === undefined) {
      const gone = await goneBranch(steps, from).catch((error) => {
        if (
          error instanceof Unfinished &&
          error.step.end.kind === 'cancelled'
        ) {
          throw error;
        }
        // Nobody knows whether it is gone, as before the question.
        return undefined;
      });
      return { before, after: before, gone: gone ?? steps.handOver(PULL) };
    }
    const { ahead, behind } = await steps.distance(before, commit);
    if (behind === 0) {
      return { before, after: before };
    }
    if (ahead > 0 && facts.needsWay && choice.way === undefined) {
      refuse('way-not-chosen');
    }
    const old = await steps.refs();
    if (way.kind === 'rebase') {
      const { keepsMerges } = way;
      const after = forkPoint ?? commit;
      await steps.requireRange(after, before, commit);
      const call = {
        form: 'rebase',
        onto: commit,
        after,
        keepsMerges,
      } as const;
      await steps.run('local', call);
    } else {
      const title = {
        ...({ form: 'merge-title', id: commit, address } as const),
        ...mergedName(from.remoteRef),
      };
      const message = Buffer.from(await steps.run('prepare', title)).toString();
      const { fastForward } = way;
      await steps.run('local', {
        ...{ form: 'merge', id: commit, message: message.trimEnd() },
        ...(fastForward && { fastForward }),
      });
    }
    return moved(steps, old);
  },
};
