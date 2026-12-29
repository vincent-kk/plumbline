import type { Sha } from '@plumbline/core/tools/git';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { PullRequests } from '../types/pullRequests';

/** What is known of the pull requests and the author's picture of a commit, for whoever tells of one. */
export interface PullFacts {
  readonly trace?: PullTrace;
  /** Where the token in use for its host came from. */
  readonly authSource?: 'gh' | 'vscode';
  /** The picture of the author, to be drawn as it is; missing when the user wants none. */
  readonly picture?: string;
}

/** Where the facts come from. */
export interface PullSources {
  readonly pullRequests: Pick<PullRequests, 'authSource' | 'get' | 'picture'>;
  /** Read each time, since the user may change it. */
  readonly hoverSettings: () => { readonly showAuthorPicture: boolean };
}

/** Gives what is known now, and asks nobody. */
export function pullFacts(
  { hoverSettings, pullRequests }: PullSources,
  wt: RepoWorktree,
  commit: Sha,
): PullFacts {
  const trace = pullRequests.get(wt, commit);
  const authSource = trace?.host && pullRequests.authSource(trace.host);
  return {
    ...(trace && { trace }),
    ...(authSource && { authSource }),
    ...(hoverSettings().showAuthorPicture && {
      picture: pullRequests.picture(wt, commit),
    }),
  };
}
