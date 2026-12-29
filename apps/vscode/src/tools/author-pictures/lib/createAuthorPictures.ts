import type { Sha } from '@plumbline/core/tools/git';
import type { ApiHost } from '@plumbline/core/tools/github';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { PICTURE_LIMITS } from '../constants/loading';
import { authorFigure } from './draw/authorFigure';
import { framedImage } from './draw/framedImage';
import { loadPicture, type PictureLoad } from './load/loadPicture';

/** What the pictures are made with. */
export interface AuthorPicturesOptions extends Pick<PictureLoad, 'request'> {
  /** Gives the address of the picture of a commit's author, as known now; it asks for nothing. */
  readonly addressOf: (wt: RepoWorktree, commit: Sha) => string | undefined;
  /** The hosts whose pictures may be asked for, read at each load. */
  readonly hosts: () => readonly ApiHost[];
  /** Whether the user wants pictures, read before each load. */
  readonly isWanted: () => boolean;
  /** Gives the time in Unix seconds. */
  readonly nowSeconds: () => number;
  /** Called when another picture is there, for each worktree of which a view has shown commits. */
  readonly onLoaded: (wt: RepoWorktree) => void;
}

/** The pictures of authors, as every view draws them. */
export interface AuthorPictures {
  /**
   * Says of which commits a view shows the author now, or may in a moment, in place of those before. Their pictures are
   * loaded, now or once their addresses are known.
   * @param view - Names the view; none of its commits means that it shows nothing any more.
   */
  show(view: string, wt: RepoWorktree, commits: readonly Sha[]): void;
  /** Gives the picture to draw, embedded: that of the author when it is there, else the figure. It asks for nothing. */
  of(wt: RepoWorktree, commit: Sha): string;
  /** Call it when `addressOf` may give more. */
  addressesChanged(): void;
  /** Ends every load. */
  dispose(): void;
}

/** A commit in a view. */
interface ShownCommit {
  readonly wt: RepoWorktree;
  readonly commit: Sha;
}

const keyOf = ({ commit, wt }: ShownCommit) => `${wt.gitDir}\0${commit}`;

/**
 * Creates the pictures of one window. They are loaded ahead, so that no view waits for one, and an address is asked for
 * once, however many views show it. After a failure it is asked for again when a commit of the author comes into sight,
 * but not within `retrySeconds`.
 */
export function createAuthorPictures(
  options: AuthorPicturesOptions,
): AuthorPictures {
  const { hosts, isWanted, nowSeconds, onLoaded, request } = options;
  const stop = new AbortController();
  /** Every address that was asked for, with its picture when there is one. */
  const asked = new Map<string, string | undefined>();
  /** When a load failed, by its address. */
  const failures = new Map<string, number>();
  const views = new Map<string, readonly ShownCommit[]>();
  /**
   * The worktrees that are told of a picture. A view can go on to draw a commit of which nobody says any more that it is
   * shown, as `Commit Details` does while the file is behind another tab.
   */
  const worktrees = new Map<string, RepoWorktree>();
  /** The commits that came into sight and whose address is not known yet. */
  let arrived: readonly ShownCommit[] = [];
  let loading = 0;
  const shown = () => [...views.values()].flat();
  const addressOf = ({ commit, wt }: ShownCommit) =>
    options.addressOf(wt, commit);
  /** Lets the pictures of the commits that came into sight be asked for again, once for each time they come. */
  const forgetFailures = () => {
    for (const address of arrived.map(addressOf)) {
      const failedAt = failures.get(address ?? '') ?? Infinity;
      if (
        address !== undefined &&
        nowSeconds() - failedAt >= PICTURE_LIMITS.retrySeconds
      ) {
        failures.delete(address);
        asked.delete(address);
      }
    }
    arrived = arrived.filter((one) => addressOf(one) === undefined);
  };
  /** The next address to ask for. */
  const next = () =>
    loading < PICTURE_LIMITS.atOnce && asked.size < PICTURE_LIMITS.kept
      ? shown()
          .map(addressOf)
          .find((address) => address !== undefined && !asked.has(address))
      : undefined;
  const load = async (address: string) => {
    loading += 1;
    asked.set(address, undefined);
    const { signal } = stop;
    const image = await loadPicture(address, {
      ...{ hosts: hosts(), request, signal },
    });
    loading -= 1;
    if (signal.aborted) {
      return;
    }
    if (image === undefined) {
      failures.set(address, nowSeconds());
    } else {
      asked.set(address, framedImage(image));
      worktrees.forEach((wt) => onLoaded(wt));
    }
    fill();
  };
  const fill = () => {
    // The user can turn the pictures off at any time, also while others are loaded.
    if (stop.signal.aborted || !isWanted()) {
      return;
    }
    forgetFailures();
    for (let address = next(); address !== undefined; address = next()) {
      void load(address);
    }
  };
  return {
    show: (view, wt, commits) => {
      const before = new Set(views.get(view)?.map(keyOf));
      const present = commits.map((commit) => ({ wt, commit }));
      worktrees.set(wt.gitDir, wt);
      views.set(view, present);
      if (present.length === 0) {
        views.delete(view);
      }
      const seen = new Set(shown().map(keyOf));
      arrived = [
        ...arrived.filter((one) => seen.has(keyOf(one))),
        ...present.filter((one) => !before.has(keyOf(one))),
      ];
      fill();
    },
    of: (wt, commit) =>
      asked.get(addressOf({ wt, commit }) ?? '') ?? authorFigure(),
    addressesChanged: fill,
    dispose: () => stop.abort(),
  };
}
