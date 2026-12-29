import { REF_FOLDER } from '@plumbline/core/src/features/graph/data/constants/refFolders';
import type { MadeUpRepository } from './madeUpRepository';

/**
 * Makes the repository with the present branch following another place.
 * @param name - The branch of `origin` that it follows.
 * @param at - The title of the commit that `origin` has there; missing when it was never fetched.
 */
export function withUpstream(
  repository: MadeUpRepository,
  name: string,
  at?: string,
): MadeUpRepository {
  const { commits, refs } = repository;
  const { branches, head, remoteBranches } = refs;
  const ref = `${REF_FOLDER.remoteBranches}origin/${name}`;
  const there = commits.find(({ subject }) => subject === at);
  const others = remoteBranches.filter((one) => one.ref !== ref);
  const made = there && {
    ...{ ref, name, remote: 'origin' },
    ...{ commit: there.commit, committedAt: there.at },
  };
  return {
    ...repository,
    refs: {
      ...refs,
      branches: branches.map((one) =>
        head.kind === 'branch' && one.name === head.name
          ? { ...one, upstream: { ref } }
          : one,
      ),
      remoteBranches: made ? [...others, made] : others,
    },
  };
}
