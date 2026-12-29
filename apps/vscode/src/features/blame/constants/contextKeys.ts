/**
 * Set while the active document's blame waits for the user's fetch. The manifest shows
 * the fetch command in the palette by this key (`when` in `package.json`), so a name
 * that differs hides the command without an error.
 */
export const BLAME_DEFERRED_CONTEXT_KEY = 'plumbline.blameDeferred';

/**
 * Set while the active editor shows whole-file blame and can have the column of commits with it. The manifest offers
 * `Toggle Commits in Blame Heatmap` in its menus by this key.
 */
export const CAN_SHOW_COMMITS_CONTEXT_KEY = 'plumbline.canShowBlameCommits';

/** Set while it has them, by which the button at the top right hides or shows them. */
export const SHOWS_COMMITS_CONTEXT_KEY = 'plumbline.showsBlameCommits';
