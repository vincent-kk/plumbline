import type { Sha } from '#core/tools/git';

/** The line of `cat-file --batch-check` for a content, `<id> blob <size>`. */
const CONTENT = /^([0-9a-f]+) blob (\d+)$/gm;

/**
 * Puts contents together that are read in one call.
 * @param checked - What `cat-file --batch-check` printed of them.
 * @param limit - The most bytes of one call; what is larger, not there or no content is left out.
 */
export function planBatches(
  checked: string,
  limit: number,
): readonly (readonly Sha[])[] {
  const batches: Sha[][] = [];
  let left = 0;
  for (const [, id = '', size] of checked.matchAll(CONTENT)) {
    const bytes = Number(size);
    if (bytes > limit) {
      continue;
    }
    if (bytes > left || batches.length === 0) {
      batches.push([]);
      left = limit;
    }
    batches.at(-1)?.push(id);
    left -= bytes;
  }
  return batches;
}
