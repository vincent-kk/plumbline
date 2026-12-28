import { GIT_ERROR } from '../../constants/errorKinds';
import type { GitError } from '../../types/gitError';

/** Tells whether git answered a question with no, which some commands do by an exit code of 1. Any other is a failure. */
export const isNo = (error: GitError): boolean =>
  error.kind === GIT_ERROR.exit && error.code === 1;
