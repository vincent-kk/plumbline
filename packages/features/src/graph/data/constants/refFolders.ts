/** Where git keeps the references the graph draws. */
export const REF_FOLDER = {
  branches: 'refs/heads/',
  remoteBranches: 'refs/remotes/',
  tags: 'refs/tags/',
} as const;

/** The reference of the newest stash; the older ones are in its log only. */
export const STASH_REF = 'refs/stash';

/** What the graph asks `for-each-ref` for. */
export const DRAWN_REFS: readonly string[] = [
  ...Object.values(REF_FOLDER),
  STASH_REF,
];

/** What is checked out. */
export const HEAD_REF = 'HEAD';
