/** When the side bar reads and draws. */
export const SIDE_BAR_POLICY = {
  /** Milliseconds between two refreshes of the side bar. */
  refreshMs: 100,
  /** Milliseconds that a view of the side bar may show another commit than the cursor's. */
  staleMs: 150,
  /** Commits at the top of a visible history whose pull requests are looked up. */
  historyLookUpMax: 25,
} as const;
