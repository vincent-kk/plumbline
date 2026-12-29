import { CLOCK_MS } from '#core/tools/repo/constants/clockMs';
import type { ChangeKinds } from '../classifyChange';
import type { WatchedState } from '../readWatchedState';

/** The states of a worktree, and its index. */
export type News = ChangeKinds & { readonly index: boolean };

/** Makes news of an answer for each kind. */
export const eachKind = (tell: (kind: keyof News) => boolean): News => ({
  ...{ head: tell('head'), refs: tell('refs'), index: tell('index') },
  ...{ shallow: tell('shallow'), grafts: tell('grafts') },
});

/**
 * Tells what is another one than a listener knows. The files decide, and an event only has them looked at: the system tells of
 * a write late, twice or not at all.
 * @param heard - What events told of. It counts for what could not be read, and where nothing is known to compare with.
 * @param known - The files when the listener was told last; missing at the first look.
 * @param now - The files now; missing when the look failed.
 * @param since - When the listener began, in Unix milliseconds: what changed between that and the first look is in its files
 *   already, and may be told of late or never.
 */
export function newsOf(
  heard: News,
  known: WatchedState | undefined,
  now: WatchedState | undefined,
  since: number,
): News {
  if (known === undefined || now === undefined) {
    const isNew = now !== undefined && now.newest >= since - CLOCK_MS;
    return eachKind((kind) => isNew || heard[kind]);
  }
  return eachKind((kind) =>
    // What could not be read before is another one now, for nobody knows.
    now[kind] === undefined ? heard[kind] : known[kind] !== now[kind],
  );
}
