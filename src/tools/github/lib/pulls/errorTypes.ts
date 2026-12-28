/**
 * Reads the types of the errors beside a GraphQL answer.
 * @param errors - The field `errors` of the body, in whatever form it came.
 * @returns One type per error, `undefined` for an error without one. Errors that are no list
 *   count as one without a type, so that they are never taken for an answer without errors.
 */
export function errorTypes(errors: unknown): readonly unknown[] {
  if (errors === undefined || errors === null) {
    return [];
  }
  return Array.isArray(errors)
    ? errors.map((error: { type?: unknown } | null) => error?.type)
    : [undefined];
}
