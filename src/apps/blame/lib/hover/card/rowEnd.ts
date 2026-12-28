import type { Markup } from '@apps/blame/types/markup';

/** What stands at the end of a row and is never cut. */
export interface RowEnd {
  readonly piece: Markup;
  /** Its width in parts of the letters' size. */
  readonly width: number;
}
