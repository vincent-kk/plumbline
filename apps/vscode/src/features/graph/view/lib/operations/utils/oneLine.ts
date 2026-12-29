/**
 * Puts the facts of a question into its one line.
 * @param told - One sentence each, without its end; what is not so is left out.
 */
export const oneLine = (
  ...told: readonly (string | false | undefined)[]
): readonly string[] => {
  const line = told.filter(Boolean).join('. ');
  return line === '' ? [] : [line];
};
