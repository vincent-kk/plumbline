import { TEXTS } from '../../constants/texts';
import type { Reviewing } from '../../types/reviewing';
import { drawSash } from './drawSash';

/** Two rows, which stay in sight of a part and of the files. */
const LEAST_PART = 54;
const LEAST_FILES = 96;

/** Draws the edge below a part of the review, which gives it some of the room of the files. */
export const partSash = (
  part: 'description' | 'commits',
  { shape, size }: Reviewing,
): readonly HTMLElement[] =>
  // Without the files the parts have all the room that they need.
  shape.isChangesFolded
    ? []
    : [
        drawSash({
          ...{ label: TEXTS.heights[part], sizes: 'above' },
          least: LEAST_PART,
          most: (above) => {
            const files = document.querySelector('.files')?.clientHeight ?? 0;
            const free = Math.max(0, files - LEAST_FILES);
            return Math.min(above.scrollHeight, above.clientHeight + free);
          },
          keep: (height) => size(part, height),
        }),
      ];
