import type { ChangedFile } from '@plumbline/core/features/pull-request/diff';
import type { OpenedPull } from '@plumbline/core/tools/github';
import type { Unsent, UnsentOperation } from '../../types/unsent';

/**
 * Makes the operations of a press that marks files as read or not. Only what differs from GitHub waits, so that a press
 * that is taken back leaves nothing to send, unless GitHub can have been told otherwise since it was last heard. A file that
 * GitHub has not told of counts as not read.
 * @param paths - Those that are no file of the pull request are left out.
 * @param before - The ticks that this window knew of at the press, before it read them again.
 */
export function tickOperations(
  { marks, ticks }: Unsent,
  files: readonly ChangedFile[],
  { viewed }: Pick<OpenedPull, 'viewed'>,
  paths: readonly string[],
  isViewed: boolean,
  before: Unsent['ticks'] = new Map(),
): readonly UnsentOperation[] {
  const contents = new Map(files.map(({ newId, path }) => [path, newId]));
  return [...new Set(paths)].flatMap((path): UnsentOperation[] => {
    const blob = contents.get(path);
    if (blob === undefined) {
      return [];
    }
    const mark = marks.get(path);
    const isMarkedOtherwise = mark?.blob === blob && mark.isViewed !== isViewed;
    // Another window has sent it or taken it back.
    const isLetGoElsewhere =
      !ticks.has(path) && before.get(path)?.isViewed === !isViewed;
    if (
      (viewed.get(path) === 'viewed') === isViewed &&
      !isMarkedOtherwise &&
      !isLetGoElsewhere
    ) {
      return ticks.has(path) ? [{ op: 'untick', path }] : [];
    }
    return [{ op: 'tick', path, isViewed, blob }];
  });
}
