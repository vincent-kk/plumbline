import type { RewritePlan } from '@plumbline/core/src/features/graph/actions/types/rewritePlan';
import type { MadeUpCommit, MadeUpRepository } from './madeUpRepository';

/** An id that differs from that of the commit it is made from. */
const newId = (id: string) => id.slice(3) + id.slice(0, 3);

/**
 * Makes the repository as it is after its last commits were joined or moved.
 * @param joinedMessage - What the user wrote for the joined commit.
 */
export function withPlan(
  repository: MadeUpRepository,
  { groups }: RewritePlan,
  joinedMessage = '',
): MadeUpRepository {
  const { commits, pulls, refs } = repository;
  const { head } = refs;
  const planned = new Set(groups.flatMap((group) => group.commits));
  const old = commits.filter(({ commit }) => planned.has(commit));
  const [oldest, newest] = [old.at(-1), old[0]];
  if (head.kind !== 'branch' || oldest === undefined || newest === undefined) {
    return repository;
  }
  let [parent = ''] = oldest.parents;
  const made = groups.flatMap(({ commits: ids }, index): MadeUpCommit[] => {
    const first = old.find(({ commit }) => commit === ids[0]);
    if (first === undefined) {
      return [];
    }
    const commit = newId(first.commit);
    const [subject = first.subject] = (ids.length > 1 ? joinedMessage : '')
      .split('\n')
      .filter(Boolean);
    const one = {
      ...first,
      commit,
      parents: parent === '' ? [] : [parent],
      subject,
    };
    parent = commit;
    // The new commits come after everything they stand on.
    return [{ ...one, at: newest.at + index }];
  });
  const at = commits.indexOf(newest);
  // What still leads to the old commits, such as a tag or a stash, keeps them in sight.
  const kept = commits.slice(at);
  return {
    ...repository,
    commits: [...commits.slice(0, at), ...made.reverse(), ...kept],
    pulls,
    refs: {
      ...refs,
      head: { ...head, commit: parent },
      branches: refs.branches.map((one) =>
        one.name === head.name ? { ...one, commit: parent } : one,
      ),
    },
  };
}
