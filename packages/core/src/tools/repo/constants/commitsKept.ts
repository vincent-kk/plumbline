/**
 * How many commits each memory of a window keeps, for all worktrees together. What is remembered of one takes about 0.75 KB
 * in all of them, so that they stay within some 15 MB however long the window is open.
 */
export const COMMITS_KEPT = 20_000;
