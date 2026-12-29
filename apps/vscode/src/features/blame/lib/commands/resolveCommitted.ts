import {
  isUncommitted,
  type BlameGroup,
} from '@plumbline/core/tools/blame-engine';
import type { DocumentRecord } from '../../types/documentRecord';
import { resolveTarget, type ActionTarget } from './resolveTarget';
import { tellNoCommit } from './tellNoCommit';

/** A line that is in a commit. */
export type CommittedTarget = ActionTarget & { readonly group: BlameGroup };

/**
 * Finds an action's target as `resolveTarget` does, when its line is in a commit.
 * @returns The target; `undefined` after the user was told why there is none.
 */
export function resolveCommitted(
  records: ReadonlyMap<string, DocumentRecord>,
  args: unknown,
): CommittedTarget | undefined {
  const target = resolveTarget(records, args);
  const { group } = target ?? {};
  if (
    target === undefined ||
    group === undefined ||
    isUncommitted(group.commit)
  ) {
    tellNoCommit(records, args);
    return undefined;
  }
  return { ...target, group };
}
