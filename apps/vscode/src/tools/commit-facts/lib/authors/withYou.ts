import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { ownName } from './ownName';

/**
 * Marks the author by `ownName` when the commit's mapped author mail equals the user's email,
 * compared in lowercase (card `len-22`).
 * @param userEmail - The worktree's `user.email`, or `undefined` when unset.
 * @returns A copy with the marked name, or `info` itself.
 */
export function withYou(
  info: CommitInfo,
  userEmail: string | undefined,
): CommitInfo {
  return userEmail !== undefined &&
    info.authorMail.toLowerCase() === userEmail.toLowerCase()
    ? { ...info, authorName: ownName(info.authorName) }
    : info;
}
