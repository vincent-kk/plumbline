import { ROW_HEIGHT } from '../../constants/sizes';

/** The row whose details open. */
interface Opened {
  /** Where the graph is scrolled to before. */
  readonly scrollTop: number;
  /** Where the row begins before and after, since other details may close above it. */
  readonly before: number;
  readonly after: number;
  /** The height of the list on the screen. */
  readonly height: number;
  /** The height of the details. */
  readonly details: number;
}

/**
 * Tells where to scroll to so that the row stays where it is on the screen. It gives way as far as its
 * details have to be in sight, but never beyond the upper edge.
 */
export function openedScroll({
  after,
  before,
  details,
  height,
  scrollTop,
}: Opened): number {
  const held = after - (before - scrollTop);
  const needed = after + ROW_HEIGHT + details - height;
  return Math.max(0, Math.min(after, Math.max(held, needed)));
}
