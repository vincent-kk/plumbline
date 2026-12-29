import type { Sha } from '@plumbline/core/tools/git';
import type { PullRequests } from '#vscode/tools/pull-words';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { HostMessage } from '../../types/hostMessage';
import { knownPullOf } from './knownPullOf';

/** Tells the page the pull request of the one commit whose menu is open. */
export interface MenuPull {
  /**
   * Tells what is known of a commit now and whenever that is something else, in place of the one before. GitHub is asked about
   * it unless it has answered, or the user wants to press for that.
   * @param request - That of the page, which every message about it carries.
   */
  follow(request: number, commit: Sha): void;
  /** Asks GitHub about the commit that this request follows. @returns Whether it still does. */
  lookUp(request: number): boolean;
  /** Gives the page of a pull request that was told of a commit; the last menu counts, also once it is closed. */
  urlOf(commit: Sha, number: number): string | undefined;
  /** The menu is closed. An answer that is on its way is kept by the tracer. */
  leave(): void;
  dispose(): void;
}

/** Creates it. The page has one menu at a time. @param view - Names the page to the tracer. */
export function createMenuPull(
  pullRequests: PullRequests,
  worktree: RepoWorktree,
  view: string,
  post: (message: HostMessage) => void,
): MenuPull {
  /** The commit of the last menu, with the pages by the numbers that were told of it. */
  let last: { readonly commit: Sha; readonly urls: Map<number, string> } = {
    ...{ commit: '', urls: new Map() },
  };
  let followed:
    { readonly request: number; told: string; isPressed: boolean } | undefined;
  const tell = () => {
    if (followed === undefined) {
      return;
    }
    const trace = pullRequests.get(worktree, last.commit);
    const { host, number, url } = trace ?? {};
    const pull = knownPullOf(
      trace,
      followed.isPressed || pullRequests.mayLookUp(),
      host === undefined ? undefined : pullRequests.authSource(host),
    );
    if (number !== undefined && url !== undefined) {
      last.urls.set(number, url);
    }
    const text = JSON.stringify(pull);
    if (text !== followed.told) {
      followed.told = text;
      post({ kind: 'pull-request', request: followed.request, pull });
    }
  };
  const leave = () => {
    if (followed !== undefined) {
      followed = undefined;
      pullRequests.unwatch(view);
    }
  };
  const listening = pullRequests.onChange((wt) => {
    if (wt.gitDir === worktree.gitDir) {
      tell();
    }
  });
  return {
    follow: (request, commit) => {
      last = { commit, urls: new Map() };
      followed = undefined;
      // It tells of changes at once, and what it knows is told below.
      pullRequests.watch(view, worktree, [commit]);
      followed = { request, told: '', isPressed: false };
      tell();
    },
    lookUp: (request) => {
      if (followed?.request !== request) {
        return false;
      }
      followed.isPressed = true;
      pullRequests.ask(worktree, last.commit);
      return true;
    },
    urlOf: (commit, number) =>
      commit === last.commit ? last.urls.get(number) : undefined,
    leave,
    dispose: () => {
      leave();
      listening.dispose();
    },
  };
}
