import { WIDE } from '@plumbline/core/tools/safe-text';

/** Widths in parts of the letters' size, by the first pattern that fits; estimated by eye. */
const WIDTHS: readonly (readonly [RegExp, number])[] = [
  [WIDE, 1],
  [/[mwMW@%&…]/, 0.88],
  [/[iljtfrI.,:;'"!|()[\]{}/\\ -]/, 0.32],
  [/[A-Z]/, 0.68],
];
const LETTER = 0.57;

/** Estimates how wide a text is drawn, in parts of the size of its letters. */
export const textWidth = (text: string): number =>
  [...text].reduce(
    (sum, letter) =>
      sum + (WIDTHS.find(([pattern]) => pattern.test(letter))?.[1] ?? LETTER),
    0,
  );
