import { LEAST_SHARE } from '../../constants/limits';
import type { Change } from '../../types/change';
import { blockOf, sizeOf } from './blockOf';
import { cutLines } from './cutLines';

/** Room for the line that says how many more there are. */
const LAST_LINE = 30;

/** The blocks of the files that have lines, in their order, and the files of which not every line is in them. */
export interface SharedRoom {
  readonly blocks: readonly string[];
  readonly shortened: readonly string[];
}

/**
 * Shares the room for the changes among the files. A small file stays whole, and what it leaves goes to the larger ones.
 * @param characters - The most that all blocks take together.
 */
export function shareRoom(
  changes: readonly Change[],
  characters: number,
): SharedRoom {
  const wanting = changes
    .map((change) => ({ change, size: sizeOf(change) }))
    .filter(({ size }) => size > 0)
    .sort((one, other) => one.size - other.size);
  const blocks = new Map<Change, string>();
  const shortened = new Set<Change>();
  let left = characters;
  wanting.forEach(({ change, size }, at) => {
    const share = Math.max(
      LEAST_SHARE,
      Math.floor(left / (wanting.length - at)),
    );
    const name = blockOf(change, { lines: [], more: 0 }).length + 1;
    const room = share - name - LAST_LINE;
    const kept = size <= share ? change : cutLines(change, room);
    const block = blockOf(change, kept);
    if (
      change.isCut ||
      change.more > 0 ||
      size > share ||
      block.length + 1 > left
    ) {
      shortened.add(change);
    }
    if (kept.lines.length > 0 && block.length + 1 <= left) {
      blocks.set(change, block);
      left -= block.length + 1;
    }
  });
  return {
    blocks: changes.flatMap((change) => blocks.get(change) ?? []),
    shortened: changes
      .filter((change) => shortened.has(change))
      .map(({ path }) => path),
  };
}
