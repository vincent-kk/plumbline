import type { RepoWorktree } from '#core/tools/repo';
import type { CommitsOf } from '#core/tools/pr-trace/types/commitsOf';
import type { Pictures } from '../createPictures';

/** Tells the worktrees on the screen of pictures that became known, also by a lookup in another worktree. */
export interface PictureNews {
  /** Says what is on the screen from now on, after `tell`. */
  follow(shown: readonly CommitsOf[]): void;
  /** Tells each worktree with a commit that has a picture and had none. */
  tell(): void;
}

/**
 * Creates it.
 * @param onChange - Called with each such worktree.
 */
export function createPictureNews(
  { get }: Pick<Pictures, 'get'>,
  onChange: (wt: RepoWorktree) => void,
): PictureNews {
  let bare: readonly CommitsOf[] = [];
  const withoutPicture = ({ commits, wt }: CommitsOf): CommitsOf => ({
    ...{ wt, commits: commits.filter((one) => get(wt, one) === undefined) },
  });
  const tell = () => {
    const before = bare;
    bare = before.map(withoutPicture);
    before
      .filter(({ commits }, at) => bare[at]?.commits.length !== commits.length)
      .forEach(({ wt }) => onChange(wt));
  };
  return {
    follow: (shown) => {
      tell();
      bare = shown.map(withoutPicture);
    },
    tell,
  };
}
