import type { ListedProcess } from '#core/tools/platform/types/processTree';

/**
 * Finds all processes below one: those that it started, and those that they did.
 * @param pid - The number of the first one, which is not in the answer.
 * @param all - Every process of the system. One that began before its parent is no child of it: the number of its true parent,
 *   which has ended, was given to another one.
 */
export function startedBelow(
  pid: number,
  all: readonly ListedProcess[],
): readonly ListedProcess[] {
  const began = all.find((one) => one.pid === pid)?.began;
  if (began === undefined) {
    return [];
  }
  return all
    .filter(
      (one) => one.parent === pid && one.pid !== pid && one.began >= began,
    )
    .flatMap((one) => [one, ...startedBelow(one.pid, all)]);
}
