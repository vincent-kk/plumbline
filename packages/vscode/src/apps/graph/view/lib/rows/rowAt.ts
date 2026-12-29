import { ROW_HEIGHT } from '../../constants/sizes';
import type { Gap } from '../../types/rowPlace';

/** Gives the row at a height; in a gap that is the row it lies under. */
export function rowAt(top: number, gap?: Gap): number {
  const plain = Math.floor(top / ROW_HEIGHT);
  return gap === undefined || plain <= gap.after
    ? plain
    : Math.max(gap.after, Math.floor((top - gap.height) / ROW_HEIGHT));
}
