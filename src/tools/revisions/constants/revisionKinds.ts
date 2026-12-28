/** What a revision document can show; the `kind` of each `RevisionQuery`. */
export const REVISION_KIND = {
  /** A commit's header, stat and patch. */
  commit: 'commit',
  /** A file at a commit. */
  file: 'file',
  /** Nothing, as the left side of a diff without a previous commit. */
  empty: 'empty',
} as const;
