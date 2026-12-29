import { GIT_ERROR, type GitError } from '#core/tools/git';
import { IGNORE_FILE_REFUSALS } from '#core/tools/blame-engine/constants/blameFormat';

/** Whether a failure is git refusing an ignore file (card `bl-9`). */
export function refusedIgnoreFile(error: GitError): boolean {
  return (
    error.kind === GIT_ERROR.fatal &&
    IGNORE_FILE_REFUSALS.some((start) => error.stderr.includes(start))
  );
}
