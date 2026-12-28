import type { MemoryPlan } from '../types';

/** What the window is given besides the repository. */
export interface WindowPlan extends MemoryPlan {
  /** The port by which the pages are asked. */
  readonly pagePort: number;
}

/** Does in a few seconds what a user does with one part of the extension, and leaves the window as it was. */
export type Feature = (plan: WindowPlan, round: number) => Promise<void>;
