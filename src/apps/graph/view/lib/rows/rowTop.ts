import { ROW_HEIGHT } from '../../constants/sizes';
import type { Gap } from '../../types/rowPlace';

/** Gives where a row begins, in pixels from the first; a gap moves the rows below it down. */
export const rowTop = (row: number, gap?: Gap): number =>
  row * ROW_HEIGHT + (gap !== undefined && row > gap.after ? gap.height : 0);
