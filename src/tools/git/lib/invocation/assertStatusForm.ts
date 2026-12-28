import { GIT_STATUS } from '../../constants/statusForm';

/**
 * Checks the arguments of `status` against its one form.
 * @throws TypeError for any other option, and for a path.
 */
export function assertStatusForm(args: readonly string[]): void {
  const isForm =
    args.length === GIT_STATUS.length &&
    GIT_STATUS.every((word, at) => args[at] === word);
  if (!isForm) {
    throw new TypeError('git status runs only in the form of GIT_STATUS');
  }
}
