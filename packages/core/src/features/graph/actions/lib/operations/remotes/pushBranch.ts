import { REF_FOLDER } from '#core/features/graph/data';
import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { followedBy } from '../../facts/followedBy';
import { keptBranches } from '../../facts/keptBranches';
import { localBranch } from '../../facts/localBranch';
import { remoteNamed } from '../../facts/remoteNamed';
import { pushWords } from '../../command/pushWords';

/** Pushes a local branch to the one it follows, or to one of its name. */
export const pushBranch: OperationSpec<'push-branch'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { branch, remote: asked }) => {
    const refs = await read.refs();
    const local = localBranch(refs, branch);
    const upstream = followedBy(refs, local);
    // What a pull request has can be followed, but nobody pushes there.
    const followsIt =
      upstream !== undefined &&
      upstream.remoteRef.startsWith(REF_FOLDER.branches) &&
      (asked ?? upstream.remote) === upstream.remote;
    const remote = await remoteNamed(read, asked ?? upstream?.remote);
    const name = followsIt ? upstream.name : branch;
    const known = followsIt
      ? upstream
      : keptBranches(refs).find(
          (one) =>
            one.remote === remote &&
            one.remoteRef === `${REF_FOLDER.branches}${name}`,
        );
    const { commit } = local;
    // A branch that is new there has nothing to compare with.
    const distance = known
      ? await read.distance(commit, known.commit)
      : { ahead: 0, behind: 0 };
    const to = {
      ...{ remote, name },
      ...(known && { commit: known.commit, ref: known.ref }),
    };
    const { head } = refs;
    // Another one can have been checked out since the page was told.
    const isOut = head.kind === 'branch' && head.name === branch;
    const mayBeGits =
      isOut &&
      followsIt &&
      name === branch &&
      local.upstream?.isPushPlace === true;
    // git refuses to push a branch that follows several, and says nothing of that with the references.
    const isGitsPlace =
      mayBeGits && (await read.setting(`branch.${branch}.merge`)).length === 1;
    return { commit, ...distance, to, followsIt, isGitsPlace };
  },
  run: async (steps, { input: { branch }, facts: { to }, choice }) => {
    const { setsUpstream = false, force } = choice;
    const [from, onto] = [
      `${REF_FOLDER.branches}${branch}`,
      `${REF_FOLDER.branches}${to.name}`,
    ];
    if (force === 'lease' && to.commit === undefined) {
      refuse('not-found');
    }
    const lease = to.commit && { expected: to.commit };
    const forced = force === 'lease' ? lease : force;
    const call = {
      form: 'push',
      ...{ remote: to.remote, from, to: onto, setsUpstream },
      ...(forced && { force: forced }),
    } as const;
    const words = [
      ...(setsUpstream ? ['--set-upstream'] : []),
      ...(force === 'always' ? ['--force'] : []),
      ...(force === 'lease' ? [`--force-with-lease=${onto}:${to.commit}`] : []),
    ];
    const typed = pushWords(to.remote, from, onto, ...words);
    const taken = await steps.push('remote', call, typed);
    const pushed = taken.map((one) => {
      // The whole id is known only when what was there had been fetched.
      const isKnown = one.before && to.commit?.startsWith(one.before);
      return isKnown ? { ...one, before: to.commit } : one;
    });
    // The remote has it by now, also when it had been gone.
    return { pushed, ...(to.ref !== undefined && { stillThere: to.ref }) };
  },
};
