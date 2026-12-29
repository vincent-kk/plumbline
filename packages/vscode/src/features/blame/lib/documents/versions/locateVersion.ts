import type { RepoLocator } from '@plumbline/core/tools/repo';
import type { FilePlace } from '#vscode/features/blame/types/documentSource';

/**
 * Finds the worktree of a version.
 * @returns As `locate` does; a worktree that was not located in this session yet counts as none.
 */
export async function locateVersion(
  locator: Pick<RepoLocator, 'known' | 'locate'>,
  place: FilePlace,
  signal: AbortSignal,
): ReturnType<RepoLocator['locate']> {
  if ('fsPath' in place) {
    return locator.locate(place.fsPath, signal);
  }
  const worktree = locator.known(place.gitDir);
  return { ok: true, value: worktree && { worktree, path: place.path } };
}
