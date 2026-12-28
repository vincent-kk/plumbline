import type { UnfinishedStep } from './unfinishedAnswer';

/** Ends a run at a call after which it cannot go on. */
export class Unfinished extends Error {
  constructor(readonly step: UnfinishedStep) {
    super(step.call.form);
  }
}

/** Ends a run that only a terminal can go on with. */
export class HandedOver extends Error {
  constructor(readonly typed: readonly string[]) {
    super(typed.join(' '));
  }
}
