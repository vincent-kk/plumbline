/** What separates two fields in what git prints, as a placeholder of its formats. */
const NUL = '%x00';

/**
 * Makes the option by which `log` prints some fields of each commit, for `readRecords`. The call has to have
 * `GIT_OPTION.nulTerminated` too, or the last field would have no NUL after it.
 * @param fields - Placeholders of git, such as `%H`.
 * @returns The option, and the number of fields that a record has by it.
 */
export const fieldsForm = (
  fields: readonly string[],
): { readonly option: string; readonly count: number } => ({
  option: `--format=${fields.join(NUL)}`,
  count: fields.length,
});
