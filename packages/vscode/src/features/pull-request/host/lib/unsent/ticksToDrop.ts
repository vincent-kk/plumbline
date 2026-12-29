import type { ChangedFile } from '@plumbline/core/features/pull-request/diff';
import type { OpenedPull } from '@plumbline/core/tools/github';
import type { UnsentTick } from '../../types/unsent';

/** The ticks that wait for nothing any more, by path. */
export interface TicksToDrop {
  /** Their files have another content now than the one that the user has read, or are gone. */
  readonly changed: readonly string[];
  /** GitHub says the same by now. */
  readonly settled: readonly string[];
}

/** Finds the ticks that must not be sent, or need not. */
export function ticksToDrop(
  ticks: readonly (readonly [path: string, tick: UnsentTick])[],
  files: readonly ChangedFile[],
  { viewed }: Pick<OpenedPull, 'viewed'>,
): TicksToDrop {
  const contents = new Map(files.map(({ newId, path }) => [path, newId]));
  const isChanged = ([path, { blob }]: (typeof ticks)[number]) =>
    contents.get(path) !== blob;
  const isSettled = ([path, { isViewed }]: (typeof ticks)[number]) => {
    const now = viewed.get(path);
    return now !== undefined && (now === 'viewed') === isViewed;
  };
  const changed = ticks.filter(isChanged);
  const settled = ticks.filter((one) => !isChanged(one) && isSettled(one));
  return {
    changed: changed.map(([path]) => path),
    settled: settled.map(([path]) => path),
  };
}
