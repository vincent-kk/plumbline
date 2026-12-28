import type { MadeUpRepository } from './madeUpRepository';

/** The names of a team that has worked for some months. The last ones are longer than the list is wide. */
const NAMES = [
  ...['chore/tools', 'docs/manual', 'feature/camera', 'feature/drawings'],
  ...['feature/floors', 'feature/laser', 'feature/report', 'feature/units'],
  ...['fix/negative-height', 'fix/roof', 'fix/rounding', 'release/1.0'],
  'feature/measure-the-lean-of-every-door-and-window-before-winter',
];

/**
 * Gives a repository more branches, all at commits that it has.
 * @param more - How many it gets besides, as in a repository of many years.
 */
export function withBranches(
  repository: MadeUpRepository,
  more = 0,
): MadeUpRepository {
  const { commits, refs } = repository;
  const names = [
    ...NAMES,
    ...Array.from({ length: more }, (_, at) => `archive/${at + 1}`),
  ];
  const made = names.flatMap((name, at) => {
    const found = commits[(at * 3 + 4) % commits.length];
    return found === undefined || found.isStash
      ? []
      : [{ name, commit: found.commit, committedAt: found.at }];
  });
  const isNew =
    (there: readonly { readonly ref: string }[], folder: string) =>
    ({ name }: { readonly name: string }) =>
      !there.some(({ ref }) => ref === folder + name);
  const byName = (
    one: { readonly name: string },
    other: { readonly name: string },
  ) => (one.name < other.name ? -1 : 1);
  return {
    ...repository,
    refs: {
      ...refs,
      branches: [
        ...refs.branches,
        ...made
          .filter(isNew(refs.branches, 'refs/heads/'))
          .map((one) => ({ ...one, ref: `refs/heads/${one.name}` })),
      ].toSorted(byName),
      remoteBranches: [
        ...refs.remoteBranches,
        ...made
          .filter(isNew(refs.remoteBranches, 'refs/remotes/origin/'))
          .map((one) => ({
            ...{ ...one, remote: 'origin' },
            ref: `refs/remotes/origin/${one.name}`,
          })),
      ].toSorted(byName),
    },
  };
}
