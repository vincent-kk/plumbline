import type {
  OperationName,
  Refusal,
} from '@plumbline/core/features/graph/actions';
import {
  PULL_OVERTAKEN,
  REFUSALS,
} from '#vscode/features/graph/view/constants/refusals';
import type { NameOf } from '#vscode/features/graph/view/types/nameOf';

/** Says why an operation was refused, with the commit that it is about beside the reason, and then what to do. */
export function refusedTold(
  { commit, reason }: Pick<Refusal, 'commit' | 'reason'>,
  operation: OperationName,
  nameOf: NameOf,
): string {
  if (reason === 'changed' && operation === 'pull') {
    return PULL_OVERTAKEN;
  }
  const [why = '', ...next] = REFUSALS[reason].split('. ');
  const about = commit === undefined ? '' : `: ${nameOf(commit)}`;
  return [why + about, ...next].join('. ');
}
