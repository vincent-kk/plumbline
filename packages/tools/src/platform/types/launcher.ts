import type { START_FAILURE } from '../constants/startFailure';

/** What is started for a program: a file that the system can start, and what comes before the arguments. */
export interface Launcher {
  readonly file: string;
  readonly args: readonly string[];
}

/** Why nothing can be started for it. */
export interface StartFailure {
  readonly failure: (typeof START_FAILURE)[keyof typeof START_FAILURE];
}
