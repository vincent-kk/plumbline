/**
 * The `kind` of each `BlameError` that blame itself defines; the type documents what each
 * one means.
 */
export const BLAME_ERROR = {
  truncated: 'truncated',
  notBlameable: 'not-blameable',
  deferredPartialClone: 'deferred-partial-clone',
  fetchFailed: 'fetch-failed',
} as const;
