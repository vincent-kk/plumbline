/**
 * What ends a request. A signal alone ends it at any time. With `unsent` that one ends only what has
 * not left yet, further requests among it, and lets a request on its way be answered, unless too many
 * that nobody waits for are on their way to its server.
 */
export type RequestStop =
  AbortSignal | { readonly signal: AbortSignal; readonly unsent: AbortSignal };
