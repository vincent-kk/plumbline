/**
 * Outcome of an operation that can fail in an expected way: either the value or the
 * error, never both. Callers branch on `ok` instead of catching exceptions.
 */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
