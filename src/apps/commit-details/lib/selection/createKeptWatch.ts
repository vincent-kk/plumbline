import type { CommitSubject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import { isSameCommit } from './isSameCommit';

/** Names the watch over the commit that the cursor does not keep to the tracer. */
const KEPT_VIEW = 'plumbline.sideBar';

/**
 * Creates what has the commit looked up that is shown without the cursor being at it, as one that is pinned. It is told to
 * the tracer once, and once more when the pictures of authors are turned on, which are read only then.
 * @returns Takes the commit that is shown so now, or nothing.
 */
export function createKeptWatch({
  hoverSettings,
  pullRequests,
}: Pick<SideBarDependencies, 'hoverSettings' | 'pullRequests'>): (
  now: CommitSubject | undefined,
) => void {
  let kept: CommitSubject | undefined;
  let hadPictures = false;
  return (now) => {
    const { showAuthorPicture: hasPictures } = hoverSettings();
    const isTurnedOn = hasPictures && !hadPictures;
    if (now === undefined) {
      if (kept !== undefined) {
        pullRequests.unwatch(KEPT_VIEW);
      }
    } else if (isTurnedOn || !isSameCommit(kept, now)) {
      const { commit, worktree } = now;
      pullRequests.watch(KEPT_VIEW, worktree, [commit], {
        showsAuthors: true,
      });
    }
    kept = now;
    hadPictures = hasPictures;
  };
}
