import { REVIEW_TEXT } from '#vscode/features/pull-request/host/constants/presentation';
import type { FilterOutcome } from '#vscode/features/pull-request/host/types/review';
import type { FilterShown } from '#vscode/features/pull-request/host/types/toPage';
import { countOf } from './countOf';
import { toldOf } from './toldOf';

/**
 * Makes what is told of a filter.
 * @param isOn - What the user chose last.
 * @param outcome - What the shown files follow; missing while the filter does not count.
 */
export function filterShown(
  name: string,
  isOn: boolean,
  outcome: FilterOutcome | undefined,
): FilterShown {
  if (isOn !== (outcome !== undefined)) {
    return { name, isOn, isApplying: true };
  }
  if (outcome === undefined) {
    return { name, isOn };
  }
  const { files, notHidden, separator, unusable } = REVIEW_TEXT;
  if ('problem' in outcome) {
    const { text } = toldOf(outcome.problem);
    return { name, isOn, told: [unusable, text].join(separator) };
  }
  const { hidden, unjudged = 0 } = outcome;
  const { after, before } = notHidden;
  return {
    ...{ name, isOn, hidden },
    ...(unjudged > 0 && {
      told: `${before} ${countOf(unjudged, files)} ${after[unjudged === 1 ? 0 : 1]}`,
    }),
  };
}
