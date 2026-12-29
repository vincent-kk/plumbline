import {
  createAuthorPictures,
  type AuthorPictures,
  type AuthorPicturesOptions,
} from '#vscode/tools/author-pictures';
import type { PullTracer } from '@plumbline/core/tools/pr-trace';
import type { PullRequests } from '#vscode/tools/pull-words';

/** What the views use of it, and what the extension drives. */
type Pictured = Pick<PullRequests, 'watch' | 'unwatch' | 'picture'> &
  Pick<AuthorPictures, 'addressesChanged' | 'dispose'>;

/**
 * Joins the pictures of authors to the lookups, so that a view that says which commits it shows has said it for both.
 * @param tracer - Knows the address of the picture of a commit's author. No address leaves here.
 */
export function withPictures(
  tracer: Pick<PullTracer, 'watch' | 'unwatch' | 'picture'>,
  options: Omit<AuthorPicturesOptions, 'addressOf'>,
): Pictured {
  const { addressesChanged, dispose, of, show } = createAuthorPictures({
    ...options,
    addressOf: (wt, commit) => tracer.picture(wt, commit),
  });
  /** The worktree each view showed last, which its end does not name. */
  const views = new Map<string, Parameters<typeof show>[1]>();
  return {
    ...{ addressesChanged, dispose, picture: of },
    watch: (view, wt, commits, details = {}) => {
      const { knownOnly = [], showsAuthors = false } = details;
      tracer.watch(view, wt, commits, { knownOnly, showsAuthors });
      views.set(view, wt);
      show(view, wt, showsAuthors ? [...commits, ...knownOnly] : []);
    },
    unwatch: (view) => {
      tracer.unwatch(view);
      const wt = views.get(view);
      if (wt !== undefined) {
        views.delete(view);
        show(view, wt, []);
      }
    },
  };
}
