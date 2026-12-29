import * as fs from 'node:fs';
import type { RepoChange, RepoWorktree } from '../../types/repoWorktree';
import {
  watchRepository,
  type RepositoryParts,
  type RepositoryWatch,
} from './watchRepository';

/** How long a watch stays open that nobody listens to: closing it has all others lose events, and a tab is soon opened again. */
const KEPT_MS = 30_000;
/**
 * How long after a watch was opened or closed the files are looked at. On macOS all watches of a process lose then what they
 * were not told yet, and hear again a moment later: less than three seconds were seen on a busy machine.
 */
const LOOK_BACK_MS = 3_000;

/** One who listens to a worktree. */
export interface WorktreeWatch {
  /** Has the files looked at, for a moment at which the listener wants to be sure: the system does not tell of every write. */
  check(): void;
  /** Ends the listening at once. */
  dispose(): void;
}

/** Watches the repositories, and keeps the changes of an operation together. */
export interface ChangeGate {
  /**
   * Listens to what may have changed in a worktree's git folders (card `repo-2`). A listener is told only of files that are
   * others since it was told last, and of nothing while the repository is held. Once with `gone`, and then no more.
   * @param on - Receives each change; it reads the values again through the `git` module.
   * @param onIndex - Hears when git wrote the index of this worktree, as after `git add`. It is no `RepoChange`: no commit,
   *   name or line has another answer by it, and git writes it often.
   */
  watch(
    wt: RepoWorktree,
    on: (change: RepoChange) => void,
    onIndex?: () => void,
  ): WorktreeWatch;
  /**
   * Holds back every change of a repository, whichever worktree hears of it. An operation that is made of others holds it
   * around them, and the last hold that ends tells of all.
   * @param commonDir - The folder its worktrees share.
   * @returns What ends the hold, to be called once. While a hold around it goes on it resolves at once, and else when every
   *   listener was told of all of it at once. A hold that began meanwhile tells of this one too, and this one does not wait
   *   for its end, which can be far. With `isChanged` it is told in any case, because the files do not show everything that
   *   an operation can change.
   */
  hold(commonDir: string): (isChanged: boolean) => Promise<void>;
  /**
   * Says whether the user is at the window. While that is so the files are looked at every few seconds, by their times and sizes
   * alone: the system drops events when much is written on the machine, and nobody learns of it.
   */
  setInFront(isInFront: boolean): void;
  /** Closes every watch at once. */
  dispose(): void;
}

/**
 * Creates the gate, which has one watch for each repository. An operation of git writes many files one after the other, and
 * whoever listens would read the repository again in the middle of it and once more at its end.
 */
export function createChangeGate(parts: RepositoryParts): ChangeGate {
  const repositories = new Map<string, RepositoryWatch>();
  const closing = new Map<string, NodeJS.Timeout>();
  let looking: NodeJS.Timeout | undefined;
  let isOver = false;
  let isFront = false;
  /** Has all files looked at once the watches hear again; see `LOOK_BACK_MS`. */
  const lookBack = () => {
    clearTimeout(looking);
    const look = () => repositories.forEach(({ check }) => check());
    looking = setTimeout(look, LOOK_BACK_MS).unref();
  };
  const restLater = (commonDir: string) => {
    const end = () => {
      closing.delete(commonDir);
      const repository = repositories.get(commonDir);
      if (repository?.isIdle()) {
        repository.close();
        repositories.delete(commonDir);
        lookBack();
      }
    };
    clearTimeout(closing.get(commonDir));
    if (isOver) {
      return;
    }
    // The watch of a folder that is gone hears of no new one in its place.
    const wait = fs.existsSync(commonDir) ? KEPT_MS : 0;
    closing.set(commonDir, setTimeout(end, wait).unref());
  };
  const repositoryOf = (commonDir: string) => {
    const known = repositories.get(commonDir);
    const repository =
      known ??
      watchRepository(commonDir, parts, {
        onIdle: () => restLater(commonDir),
        onRenewed: lookBack,
      });
    repository.setInFront(isFront);
    repositories.set(commonDir, repository);
    return repository;
  };
  return {
    watch: (wt, on, onIndex) => {
      const repository = repositoryOf(wt.commonDir);
      const dispose = repository.listen(wt, { on, onIndex });
      return { check: repository.check, dispose };
    },
    hold: (commonDir) => {
      const release = repositoryOf(commonDir).hold();
      return async (isChanged) => {
        await release(isChanged);
        restLater(commonDir);
      };
    },
    setInFront: (isInFront) => {
      isFront = isInFront;
      repositories.forEach((one) => one.setInFront(isInFront));
    },
    dispose: () => {
      isOver = true;
      clearTimeout(looking);
      closing.forEach((timer) => clearTimeout(timer));
      repositories.forEach((repository) => repository.close());
      repositories.clear();
    },
  };
}
