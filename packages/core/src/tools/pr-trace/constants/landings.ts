/** The ways of a commit into a branch. */
export const LANDING = {
  /** It is on the line of the branch itself: made there, squashed or rebased onto it, or fast-forwarded. */
  direct: 'direct',
  merged: 'merged',
  /** The branch does not contain it. */
  absent: 'absent',
} as const;
