import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { PULL_TEXT } from '../constants/pullText';
import { containingPull } from './containingPull';
import type { ShownPull } from './shownPulls';

/** The pull request that brought a commit, which has a page. */
export type BringingPull = ShownPull & {
  readonly url: string;
  /** The icon while its state is not known. */
  readonly unknownIcon: string;
};

/** Gives the pull request whose number stands beside a commit; nothing while none is known. */
export function broughtBy(
  trace: PullTrace | undefined,
): BringingPull | undefined {
  const pull = containingPull(trace);
  const { icon } = PULL_TEXT.grades[trace?.grade ?? 'open'];
  return pull?.url === undefined
    ? undefined
    : { ...pull, url: pull.url, unknownIcon: icon };
}
