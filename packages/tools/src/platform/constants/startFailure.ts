/** Why a program cannot be started, by the codes that the system has for it. */
export const START_FAILURE = {
  /** There is no such program, or no Node for its script. */
  missing: 'ENOENT',
  /** It is there, and nobody knows how to start it without a shell. */
  unknownForm: 'ENOEXEC',
} as const;
