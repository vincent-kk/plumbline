/** What the program ends with. */
export const EXIT = {
  /** There is an answer; that no pull request is known is one too. */
  answered: 0,
  /** git failed, or what was asked about is not there. */
  failed: 1,
  /** The words of the command are not understood. */
  misused: 2,
} as const;
