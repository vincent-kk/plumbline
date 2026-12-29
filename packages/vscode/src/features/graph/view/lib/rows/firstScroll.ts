import { ROW_HEIGHT } from '../../constants/sizes';

/**
 * Tells where a graph is first shown (card `gv-10`): at its top, unless the row of `HEAD` would be out
 * of sight there. In a repository with many remote branches the first screen has nothing else.
 * @param height - That of the list, in pixels.
 */
export function firstScroll(headRow: number, height: number): number {
  const top = headRow * ROW_HEIGHT;
  return top + ROW_HEIGHT <= height ? 0 : Math.round(top - height / 3);
}
