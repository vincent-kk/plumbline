/** What a hostile test compares about one blame run. */
export type BlameObservation =
  | {
      /** One `<commit> <original line> <final line> <original path>` row per final line. */
      readonly mapping: string;
      /** SHA-1 of the raw output bytes. */
      readonly sha1: string;
      /** The output without the author and committer name and mail lines. */
      readonly nonIdentity: string;
    }
  | { readonly error: string };
