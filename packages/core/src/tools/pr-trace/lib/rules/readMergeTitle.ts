/** The title GitHub gives a merge commit; the second group is the head's owner. */
const MERGE_TITLE = /^Merge pull request #([1-9]\d{0,8}) from (?:([^/\s]+)\/)?/;

/** What GitHub's title of a merge commit says. */
export interface MergeTitle {
  readonly number: number;
  /** The owner of the merged branch in lower case, when the title names one. */
  readonly owner?: string;
}

/**
 * Reads the title of a merge that GitHub made.
 * @returns The number and owner, or `undefined` for any other title.
 */
export function readMergeTitle(title: string): MergeTitle | undefined {
  const [, digits, owner] = MERGE_TITLE.exec(title) ?? [];
  return digits === undefined
    ? undefined
    : {
        number: Number(digits),
        ...(owner === undefined ? {} : { owner: owner.toLowerCase() }),
      };
}
