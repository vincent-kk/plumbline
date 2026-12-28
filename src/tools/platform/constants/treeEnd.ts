/** How often a process that is ending is looked at. */
export const LOOK_MS = 25;

/** On Windows, how long the started one has to end by itself before what it started is looked for again. */
export const LOOK_AGAIN_MS = 1_000;

/** How long Windows has to list all processes, which takes about half a second. */
export const LIST_LIMIT_MS = 3_000;
