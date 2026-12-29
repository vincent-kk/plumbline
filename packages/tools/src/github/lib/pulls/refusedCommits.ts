/** The name `buildPullsQuery` gives the field of a commit. */
const COMMIT_FIELD = /^c\d+$/;

/**
 * Reads which commits the errors of a GraphQL answer are about, by the path GitHub gives an
 * error, such as `["repository", "c3", "associatedPullRequests"]`.
 * @param errors - The field `errors` of the body.
 * @returns The names of their fields, or `undefined` when an error is about anything else.
 */
export function refusedCommits(
  errors: unknown,
): ReadonlySet<string> | undefined {
  const fields = (Array.isArray(errors) ? errors : [undefined]).map(
    (error: { path?: unknown } | null | undefined) =>
      Array.isArray(error?.path) ? String(error.path[1]) : '',
  );
  return fields.every((field) => COMMIT_FIELD.test(field))
    ? new Set(fields)
    : undefined;
}
