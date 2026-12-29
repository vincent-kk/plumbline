import type { CheckoutEnd } from '#vscode/extension/types/checkout';

/** The user gave up the wait for a remote, before anything was checked out. */
export const CANCELLED = {
  kind: 'not-fetched',
  failure: { kind: 'cancelled' },
} as const satisfies CheckoutEnd;
