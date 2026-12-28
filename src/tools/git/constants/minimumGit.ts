/** The oldest git release that the tests ran with (card `git-7`), in the parts that are compared. */
export const MINIMUM_GIT_VERSION = { major: 2, minor: 50, patch: 0 } as const;

const { major, minor, patch } = MINIMUM_GIT_VERSION;

/** The same as a text, for whoever tells the user. */
export const MINIMUM_GIT = `${major}.${minor}.${patch}`;
