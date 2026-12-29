import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { shownPulls, type ShownPull } from './shownPulls';

/** Gives the pull request that brought a commit, also one of which only the number is known. */
export const containingPull = (
  trace: PullTrace | undefined,
): ShownPull | undefined => shownPulls(trace)[0];
