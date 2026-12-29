import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathOf } from '#core/tools/platform';

/** How long to wait before a lost watch is opened again; the last one goes on. */
const RETRY_MS: readonly number[] = [2_000, 10_000, 60_000];
/** The system refuses a watch a moment after it was asked, and not at once. */
const REFUSAL_MS = 100;
/** How long after an event it is seen whether the folder is still the same one. */
const SAME_MS = 100;

/** Reads by what a folder is known; nothing when there is none, or none that can be read, as one that Windows is about to delete. */
function folderAt(folder: string): fs.BigIntStats | undefined {
  try {
    return fs.statSync(folder, { bigint: true });
  } catch {
    return undefined;
  }
}

/** A folder that nobody has changed yet has one time for both; a system that does not know when it was made has so for each. */
const isAsMade = ({ birthtimeNs, ctimeNs }: fs.BigIntStats) =>
  birthtimeNs === ctimeNs;

/**
 * Tells whether another folder was made in the place of one. The number of the first can be given again at once, so the time counts too
 * at which it was made, where the system knows it.
 */
const isAnother = (
  before: fs.BigIntStats | undefined,
  present: fs.BigIntStats,
): boolean =>
  before?.ino !== present.ino ||
  (before.birthtimeNs !== present.birthtimeNs &&
    !(isAsMade(before) && isAsMade(present)));

/** Opens a watch of a folder. */
export type OpenWatch = (
  folder: string,
  options: { readonly recursive: boolean },
  tell: (event: string, name: string | null) => void,
) => Pick<fs.FSWatcher, 'close'> & {
  on(event: 'error', listener: () => void): unknown;
};

/** What a watch of a folder stands on, which a test replaces. */
export interface WatchParts {
  readonly open?: OpenWatch;
  /** The waits before a lost watch is opened again. */
  readonly retryMs?: readonly number[];
}

/** Who hears a watch of a folder. */
export interface FolderListener {
  /** Hears of an entry that changed, or of none by name when it may be any. */
  readonly onEvent: (changed: string | undefined) => void;
  /** Hears that the system refuses the watch or gives it back, and after each try: what changed meanwhile was not told. */
  readonly onTry: (isLost: boolean) => void;
}

/**
 * Watches a folder with Node's `fs.watch`. A system can refuse a watch or end it; it is then opened again and again.
 * @returns What closes it.
 */
export function watchFolder(
  folder: string,
  options: { readonly recursive: boolean },
  { onEvent, onTry }: FolderListener,
  { open = fs.watch, retryMs = RETRY_MS }: WatchParts,
): () => void {
  let watcher: ReturnType<OpenWatch> | undefined;
  let retrying: NodeJS.Timeout | undefined;
  let isOver = false;
  let tries = 0;
  const close = () => {
    watcher?.close();
    watcher = undefined;
  };
  /** The folder that the watch was opened for. */
  let watched: fs.BigIntStats | undefined;
  let seeing: NodeJS.Timeout | undefined;
  /** Whether the last thing told is of the folder itself. */
  let isItselfTold = false;
  /** Opens the watch anew when another folder is in the place of its own, of which it would never hear. */
  const seeWhether = () => {
    seeing = undefined;
    isItselfTold = false;
    const present = folderAt(folder);
    if (watcher && present && isAnother(watched, present)) {
      close();
      openAgain();
    }
  };
  const hear = (_event: string, name: string | null) => {
    seeing ??= setTimeout(seeWhether, SAME_MS);
    // Of a deleted folder Linux tells by no letter, macOS by its name, and Windows by its whole path, thousands of times a second
    // until the watch is closed.
    const isItself =
      name === '' ||
      name === path.basename(folder) ||
      (name !== null && pathOf('windows').isAbsolute(name));
    if (!isItself || !isItselfTold) {
      onEvent(name === null || isItself ? undefined : path.join(folder, name));
    }
    isItselfTold = isItself;
  };
  const lose = () => {
    close();
    if (isOver || retrying !== undefined) {
      return;
    }
    const wait = retryMs[Math.min(tries, retryMs.length - 1)];
    tries += 1;
    retrying = setTimeout(openAgain, wait);
    onTry(true);
  };
  const start = () => {
    try {
      // Before it is opened: one that comes in between is seen as another one.
      watched = folderAt(folder);
      watcher = open(folder, options, hear);
      watcher.on('error', lose);
    } catch {
      // Later, since the caller does not have this watch yet.
      queueMicrotask(lose);
    }
  };
  const openAgain = () => {
    retrying = undefined;
    start();
    setTimeout(() => {
      if (!isOver && retrying === undefined) {
        tries = 0;
        onTry(false);
      }
    }, REFUSAL_MS);
  };
  start();
  return () => {
    isOver = true;
    clearTimeout(retrying);
    clearTimeout(seeing);
    close();
  };
}
