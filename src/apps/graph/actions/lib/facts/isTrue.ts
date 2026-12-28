/** The words by which git takes a setting for on. */
export const TRUE = ['true', 'yes', 'on', '1', ''];

/** Tells whether a setting of git is on; the last of its values counts. */
export const isTrue = (values: readonly string[]): boolean =>
  TRUE.includes(values.at(-1)?.toLowerCase() ?? 'false');
