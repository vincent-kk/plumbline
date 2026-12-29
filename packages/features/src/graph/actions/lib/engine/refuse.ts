import type { Reason, Refusal } from '../../types/answer';

/** Ends an operation with a refusal; the engine turns it into the answer. */
export class Refused extends Error {
  constructor(readonly refusal: Refusal) {
    super(refusal.reason);
  }
}

/** Refuses an operation, from wherever that is found out. */
export function refuse(
  reason: Reason,
  about: Pick<Refusal, 'commit' | 'files'> = {},
): never {
  throw new Refused({ kind: 'refused', reason, ...about });
}
