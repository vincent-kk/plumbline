import * as fs from 'node:fs';
import * as path from 'node:path';
import { samePath, systemKind } from '#core/tools/platform';
import { GIT_INDEX_FILE } from '../../constants/gitFileNames';
import type { RepoChange, RepoWorktree } from '../../types/repoWorktree';
import { classifyChange } from './classifyChange';
import {
  readIndexVersion,
  readWatchedStates,
  type WatchedState,
} from './readWatchedState';
import { createLook } from './utils/createLook';
import { eachKind, newsOf, type News } from './utils/newsOf';
import { watchFolder, type WatchParts } from './utils/watchFolder';

/** How a relative path begins when it leads out of its base folder. */
const PARENT_FOLDER = '..';

/** How long after a look the files are looked at without an event, while the window is in front. */
const UNASKED_MS = 3_000;
/** How many times as long as a look took there is no such look after it: they take no more than a fiftieth of the time. */
const UNASKED_REST_TIMES = 50;
/** The longest wait for one: a look that hung, as while the machine slept, would else keep the next one away for hours. */
const MOST_UNASKED_MS = 60_000;

/** Who hears of the changes of a worktree. */
export interface Listener {
  readonly on: (change: RepoChange) => void;
  readonly onIndex: (() => void) | undefined;
}

/** What the watch of a repository stands on. */
export interface RepositoryParts extends WatchParts {
  /** Gets what a listener throws, so that the others hear of the change all the same. */
  readonly onFailure: (error: unknown) => void;
  /** Reads the versions of the watched files of some worktrees of one repository, in their order. */
  readonly readFiles?: typeof readWatchedStates;
}

/** The one watch of a repository, whoever listens. */
export interface RepositoryWatch {
  /** @returns What ends the listening. */
  listen(wt: RepoWorktree, listener: Listener): () => void;
  /** Has all files looked at a moment later. */
  check(): void;
  /** @returns What ends the hold; see `ChangeGate`. */
  hold(): (isChanged: boolean) => Promise<void>;
  /**
   * Has the files looked at now and then, or no more. The first look comes at once.
   * @param isInFront - Whether the user is at the window.
   */
  setInFront(isInFront: boolean): void;
  /** Whether nobody listens and nothing holds it. */
  isIdle(): boolean;
  close(): void;
}

/** A worktree that is listened to. */
interface Place {
  readonly wt: RepoWorktree;
  readonly since: number;
  readonly listeners: Set<Listener>;
  /** The files when its listeners were told last. */
  known?: WatchedState | undefined;
  heard: News;
  /** Whether its listeners were told that the watch is lost; missing when not all of them were told the same. */
  isStopped: boolean | undefined;
}

const NOTHING = eachKind(() => false);
const isAny = ({ index: _, ...kinds }: News) =>
  Object.values(kinds).includes(true);
const joined = (one: News, other: News) =>
  eachKind((kind) => one[kind] || other[kind]);

/**
 * Watches the common folder of a repository recursively, and the git folder of a worktree that lies outside of it. Its files
 * decide what is told: each listener hears of those that are others since it was told last.
 * @param onRenewed - Called when a watch was opened or closed, by which others can have lost events.
 * @param onIdle - Called when nobody listens any more.
 */
export function watchRepository(
  commonDir: string,
  { onFailure, readFiles = readWatchedStates, ...parts }: RepositoryParts,
  { onIdle, onRenewed }: Record<'onIdle' | 'onRenewed', () => void>,
): RepositoryWatch {
  const places = new Map<string, Place>();
  /** What closes the watch of each folder. */
  const folders = new Map<string, () => void>();
  const lost = new Set<string>();
  /** Whether all files are to be looked at, although no event told of them. */
  let isDue = false;
  let holds = 0;
  /** How often a hold began or ended. */
  let turns = 0;
  /** Whether a hold has changed the repository and nobody was told yet. */
  let isChanged = false;
  let isInFront = false;
  /** When the last look at all files ended, and how long it took. */
  let looked = { at: -Infinity, tookMs: 0 };
  let unasked: NodeJS.Timeout | undefined;

  /** Has all files looked at a while after the last time, for nobody says so when the system dropped an event. */
  const lookLater = (leastMs: number) => {
    clearTimeout(unasked);
    if (isInFront && places.size > 0) {
      const rest = Math.min(
        looked.tookMs * UNASKED_REST_TIMES,
        MOST_UNASKED_MS,
      );
      const wait = Math.max(leastMs, rest);
      const left = Math.max(0, looked.at + wait - performance.now());
      unasked = setTimeout(check, left).unref();
    }
  };
  const drop = ({ wt }: Place) => {
    places.delete(wt.gitDir);
    if (places.size === 0) {
      clearTimeout(unasked);
      onIdle();
    }
  };
  const tell = (
    { listeners }: Place,
    { change, index }: { change: RepoChange | undefined; index: boolean },
  ) => {
    for (const one of [...listeners]) {
      try {
        // One can leave while another is told, or by what it is told itself.
        if (change !== undefined && listeners.has(one)) {
          one.on(change);
        }
        if (index && listeners.has(one)) {
          one.onIndex?.();
        }
      } catch (error) {
        onFailure(error);
      }
    }
  };
  const read = async (all: readonly Place[], isWhole: boolean) => {
    if (isWhole) {
      return readFiles(all.map(({ wt }) => wt)).catch(() => []);
    }
    // git writes the index often, as when an editor asks for the state of the files. That needs no look at the references.
    const indexes = await Promise.all(
      all.map(({ wt }) => readIndexVersion(wt)),
    );
    return all.map(
      ({ known }, at) => known && { ...known, index: indexes[at] },
    );
  };
  /** Gives what a worktree is told by its files, and knows them from now on. */
  const judge = (
    place: Place,
    heard: News,
    now: WatchedState | undefined,
    isAnyway: boolean,
  ) => {
    const { index, ...kinds } = newsOf(heard, place.known, now, place.since);
    const gone = !fs.existsSync(place.wt.gitDir);
    const stopped = lost.size > 0;
    const isTold = isAnyway || gone || isAny({ index, ...kinds });
    const isNews = isTold || stopped !== place.isStopped;
    place.known = now ?? place.known;
    place.isStopped = stopped;
    const change: RepoChange = {
      ...{ head: isAnyway || kinds.head, refs: isAnyway || kinds.refs },
      ...{ shallow: kinds.shallow, grafts: kinds.grafts },
      ...(gone && { head: true, refs: true, shallow: true, grafts: true }),
      ...{ gone, stopped },
    };
    return { change: isNews ? change : undefined, index };
  };
  const look = createLook(async () => {
    if (holds > 0) {
      return;
    }
    const turn = turns;
    const all = [...places.values()];
    const heard = all.map((place) => place.heard);
    const isWhole =
      isDue || heard.some(isAny) || all.some(({ known }) => !known);
    isDue = false;
    all.forEach((place) => (place.heard = NOTHING));
    const began = performance.now();
    const states = await read(all, isWhole);
    const at = performance.now();
    if (turn !== turns) {
      // What was read is of the middle of an operation, whose end has everything looked at again.
      isDue ||= isWhole;
      all.forEach((place, at) => {
        place.heard = joined(place.heard, heard[at] ?? NOTHING);
      });
      return;
    }
    if (isWhole) {
      looked = { at, tookMs: at - began };
      lookLater(UNASKED_MS);
    }
    // What could not be read is looked at again with the next event, whatever that is of.
    isDue ||=
      isWhole &&
      all.some((_, at) =>
        Object.values(states[at] ?? [undefined]).includes(undefined),
      );
    // All before anybody is told, who then reads the repository: what changes from now on is news.
    const news = all.map((place, at) =>
      judge(place, heard[at] ?? NOTHING, states[at], isChanged),
    );
    isChanged = false;
    all.forEach((place, at) => {
      const { change, index = false } = news[at] ?? {};
      if (change?.gone && places.get(place.wt.gitDir) === place) {
        drop(place);
      }
      tell(place, { change, index });
    });
  });
  const check = () => {
    isDue = true;
    look.ask();
  };
  const hear = (changed: string | undefined) => {
    if (places.size === 0 && !fs.existsSync(commonDir)) {
      // Who comes next needs the watch of another folder of this name.
      onIdle();
    }
    for (const place of places.values()) {
      const index = path.join(place.wt.gitDir, GIT_INDEX_FILE);
      const heard = {
        ...classifyChange(place.wt, changed),
        index: changed === undefined || samePath(changed, index, systemKind()),
      };
      place.heard = joined(place.heard, heard);
      if (heard.index || isAny(heard)) {
        look.ask();
      }
    }
  };
  const open = (folder: string, recursive: boolean) => {
    if (!folders.has(folder)) {
      const onTry = (isLost: boolean) => {
        lost[isLost ? 'add' : 'delete'](folder);
        check();
        onRenewed();
      };
      const listener = { onEvent: hear, onTry };
      folders.set(folder, watchFolder(folder, { recursive }, listener, parts));
      onRenewed();
    }
  };

  return {
    check,
    setInFront: (next) => {
      if (next !== isInFront) {
        isInFront = next;
        lookLater(0);
      }
    },
    isIdle: () => places.size === 0 && holds === 0,
    listen: (wt, listener) => {
      const { gitDir } = wt;
      const place = places.get(gitDir) ?? {
        ...{ wt, since: Date.now(), listeners: new Set<Listener>() },
        ...{ heard: NOTHING, isStopped: false },
      };
      place.listeners.add(listener);
      places.set(gitDir, place);
      if (place.isStopped) {
        // Not `false`: when the watch comes back first, the others have to hear of that.
        place.isStopped = undefined;
        look.ask(0);
      }
      open(commonDir, true);
      if (path.relative(commonDir, gitDir).startsWith(PARENT_FOLDER)) {
        open(gitDir, false);
      }
      if (place.known === undefined) {
        // What changes before the files are known is told as any change.
        look.ask(0);
      }
      return () => {
        place.listeners.delete(listener);
        if (place.listeners.size === 0 && places.get(gitDir) === place) {
          drop(place);
        }
      };
    },
    hold: () => {
      holds += 1;
      turns += 1;
      return async (isDone) => {
        isChanged ||= isDone;
        holds -= 1;
        turns += 1;
        if (holds === 0) {
          isDue = true;
          await look.now();
        }
      };
    },
    close: () => {
      look.dispose();
      // One that runs would tell them later.
      places.forEach(({ listeners }) => listeners.clear());
      places.clear();
      clearTimeout(unasked);
      folders.forEach((end) => end());
    },
  };
}
