/** What a row says of its commit. */
export interface CommitText {
  /** Its first paragraph as one line; empty when it has none. */
  readonly title: string;
  /** Its author by the mailmap. */
  readonly author: string;
  /** In Unix seconds; git keeps any number. */
  readonly authorTime: number;
}
