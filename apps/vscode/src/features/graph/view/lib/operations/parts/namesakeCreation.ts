import type { Confirmation } from '#vscode/features/graph/view/types/confirmation';
import type { Namesake } from '#vscode/features/graph/view/types/asked';
import { named } from '#vscode/features/graph/view/lib/words/named';
import { quoted } from '#vscode/features/graph/view/lib/words/quoted';
import { namesakeTold } from './namesakeTold';
import { namesakeWays } from './namesakeWays';

/** Makes what the question for a name says when a local branch has that of the remote one, and why it is not switched to. */
export function namesakeCreation(
  namesake: Namesake,
): Pick<Confirmation, 'changes' | 'ways'> {
  const { isCurrent, of, otherWorktree, ref } = namesake;
  const why =
    otherWorktree !== undefined
      ? `${named(ref)} is checked out in ${quoted(otherWorktree)}, so it cannot be switched to here`
      : `You ${isCurrent ? 'are on' : 'have'} ${named(ref)} already, and it ${namesakeTold(namesake)}`;
  return {
    changes: [
      `${why}. This creates another branch, which follows ${named(of)}`,
    ],
    ...(!isCurrent &&
      otherWorktree === undefined && {
        ways: namesakeWays(namesake, 'track-branch'),
      }),
  };
}
