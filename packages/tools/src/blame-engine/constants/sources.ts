/** The `source` of each blame answer: where its table came from. */
export const BLAME_SOURCE = {
  /** A blame run for this request and stored. */
  git: 'git',
  /** The shared cache; a background recheck should follow (card `km-3`). */
  cache: 'cache',
  /** This worktree's masked result after a recheck disagreed (card `km-4`). */
  mask: 'mask',
  /** The saved file differs from `HEAD`: a blame of the working tree file, never stored. */
  workingTree: 'working-tree',
  /** A blame of an edited document's unsaved text, never stored (card `bl-11`). */
  unsaved: 'unsaved',
} as const;
