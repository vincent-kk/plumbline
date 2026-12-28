import type { MadeUpCommit, MadeUpRepository } from './madeUpRepository';

/** Titles of commits that come in from elsewhere, the oldest first. */
const TITLES = [
  ...['Oil the hinges', 'Close the door behind you', 'Paint the frame'],
  ...['Hang the door again', 'Lock the door'],
];

/**
 * Makes the repository as it is after the present branch changed in another program.
 * @param gone - How many commits went from its end.
 * @param come - How many came to it then.
 */
export function withReload(
  repository: MadeUpRepository,
  gone: number,
  come: number,
): MadeUpRepository {
  const { commits, refs } = repository;
  const { head } = refs;
  if (head.kind !== 'branch') {
    return repository;
  }
  const [newest] = commits;
  const left = new Set<string>();
  let commit = head.commit;
  while (left.size < gone) {
    left.add(commit);
    const parents = commits.find((one) => one.commit === commit)?.parents;
    commit = parents?.[0] ?? commit;
  }
  const made = TITLES.slice(0, come).map((subject, at): MadeUpCommit => {
    const one = {
      ...{ subject, author: 'Bo Sample', at: (newest?.at ?? 0) + at + 1 },
      ...{ commit: `${at + 1}c`.repeat(20), parents: [commit] },
    };
    commit = one.commit;
    return one;
  });
  return {
    ...repository,
    commits: [
      ...made.reverse(),
      ...commits.filter((one) => !left.has(one.commit)),
    ],
    refs: {
      ...refs,
      head: { ...head, commit },
      branches: refs.branches.map((one) =>
        one.name === head.name ? { ...one, commit } : one,
      ),
    },
  };
}
