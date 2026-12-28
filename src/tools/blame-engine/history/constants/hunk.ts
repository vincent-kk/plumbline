/** The head of a change in a patch; a count that is left out is one. */
export const HUNK =
  /^@@ -(?<from>\d+)(?:,(?<removed>\d+))? \+(?<to>\d+)(?:,(?<added>\d+))? @@/;
