import type { PullTrace } from '@tools/pr-trace';
import { containingPull } from '@tools/pull-words';
import { LIMITS } from '../../constants/limits';
import type { RowPull } from '../../types/hostMessage';
import { cutText } from './cutText';

/**
 * Tells of a row what is known of its pull request, the one that the hover names beside the author; nothing while nothing is.
 */
export function rowPullOf(
  row: number,
  trace: PullTrace | undefined,
): RowPull | undefined {
  if (trace === undefined) {
    return undefined;
  }
  const { number, state, title } = containingPull(trace) ?? {};
  return {
    row,
    ...(number !== undefined && { number }),
    ...(title !== undefined && { title: cutText(title, LIMITS.titleMax) }),
    ...(state && { state }),
    ...(number !== undefined &&
      state === undefined &&
      trace.grade && { grade: trace.grade }),
  };
}
