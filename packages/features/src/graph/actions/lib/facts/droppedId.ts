import type { Sha } from '@plumbline/tools/git';

/** An id, which stands in every language after the place of the stash. */
const ID = /[0-9a-f]{40,64}/;

/**
 * Finds which stash git has dropped. Only git can tell: it knows a stash by its place, and another program can change
 * the list between a look at it and the drop.
 * @param stdout - What `git stash drop` printed when it ended well.
 */
export const droppedId = (stdout: Uint8Array): Sha | undefined =>
  ID.exec(Buffer.from(stdout).toString())?.[0];
