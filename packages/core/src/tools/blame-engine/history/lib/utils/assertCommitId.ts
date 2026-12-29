import { OBJECT_ID } from '#core/tools/git';

/**
 * Refuses anything but a full commit id, so a forged command argument never reaches
 * git as an option or a revision expression.
 * @throws TypeError when `commit` is not 40 or 64 lowercase hexadecimal digits.
 */
export function assertCommitId(commit: string): void {
  if (!OBJECT_ID.test(commit)) {
    throw new TypeError('not a commit id');
  }
}
