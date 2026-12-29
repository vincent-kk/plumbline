/** Makes a pattern that finds a text as it is written. */
export const plainPattern = (text: string): string =>
  text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
