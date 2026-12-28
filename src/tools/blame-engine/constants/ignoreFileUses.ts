/** How a blame can use the ignore file. */
export const IGNORE_FILE_USE = {
  /** The file was passed to git. */
  applied: 'applied',
  /** The file was dropped because git refused it. */
  invalid: 'invalid',
} as const;
