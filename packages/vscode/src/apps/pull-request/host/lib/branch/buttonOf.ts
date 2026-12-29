import { shortId } from '#vscode/tools/commit-facts';
import type { CheckedOut } from '@plumbline/core/tools/repo';
import { cleanText } from '@plumbline/core/tools/safe-text';
import type { PlaceBefore } from '../../types/checkout';
import type { OpenState } from '../../types/review';
import type { BranchButton } from '../../types/toPage';
import { isCheckedOut } from './isCheckedOut';
import { targetOf } from './targetOf';

/** Names what is checked out: a branch, or a commit by its short id. */
const nameOf = (one: CheckedOut) =>
  one.kind === 'branch' ? cleanText(one.name) : shortId(one.id);

/**
 * Tells what the button for the branch of a pull request offers.
 * @param here - What is checked out; missing while it is not known.
 * @param before - The way back; missing when none is known from what is checked out.
 */
export function buttonOf(
  open: Pick<OpenState, 'number' | 'opened' | 'place'>,
  here: CheckedOut | undefined,
  before: PlaceBefore | undefined,
): BranchButton | undefined {
  const target = targetOf(open);
  if (here === undefined || target === undefined) {
    return undefined;
  }
  if (!isCheckedOut(here, open)) {
    return { act: 'switch', to: cleanText(target.name) };
  }
  const on = nameOf(here);
  if (before === undefined) {
    return { act: 'none', on };
  }
  const { from } = before;
  const isCommit = from.kind === 'commit' && { isCommit: true as const };
  return { act: 'back', to: nameOf(from), ...isCommit, on };
}
