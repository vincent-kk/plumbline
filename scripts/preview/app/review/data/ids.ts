const LENGTH = 40;

/** Makes a full id from its beginning, which is all that is shown of it. */
export const fullId = (start: string): string => start.padEnd(LENGTH, '0');

/** Gives the commit that a made-up commit is compared with. */
export const parentOf = (id: string): string => `${id.slice(0, LENGTH - 1)}1`;

/** Gives the two commits of a made-up pull request, which can be told from others at a glance. */
export const spanOf = (number: number) => {
  const [base, head] = ['b', 'a'].map((side) =>
    `${side}${number}`.repeat(LENGTH).slice(0, LENGTH),
  ) as [string, string];
  return { base, head };
};
