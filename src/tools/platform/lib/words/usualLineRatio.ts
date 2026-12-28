import type { SystemKind } from '../../types/systemKind';

/** Gives the height of a line of the editor for each unit of its font size, where the user has set none. */
export const usualLineRatio = (kind: SystemKind): number =>
  kind === 'macos' ? 1.5 : 1.35;
