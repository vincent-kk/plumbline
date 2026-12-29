/**
 * Compares as blame does (`-w`, the indent heuristic), so that a line blame gives to a commit
 * lies in a change; without unchanged lines, and also for a file with a NUL byte.
 */
export const LINE_DIFF_OPTIONS: readonly string[] = [
  '-U0',
  '--inter-hunk-context=0',
  '--text',
  '-w',
  '--indent-heuristic',
];

/** The most characters read of a line, since a file made by a tool can be one long line. */
export const LINE_TEXT_MAX = 2000;
