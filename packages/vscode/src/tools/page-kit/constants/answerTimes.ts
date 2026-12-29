/** The times by which a button that one waits for answers a press. */
export const ANSWER_MS = {
  /** How long the check stands. */
  done: 1500,
  /** How long an icon that turns itself needs to turn round once, as `TURNING_STYLE` has it. */
  round: 1500,
  /** Below it nothing is shown, so that a quick answer does not flicker. */
  blink: 300,
} as const;
