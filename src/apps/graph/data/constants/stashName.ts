/** Gives git's name of the entry at a place of the stash, 0 for the newest. */
export const stashName = (place: number): string => `stash@{${place}}`;
