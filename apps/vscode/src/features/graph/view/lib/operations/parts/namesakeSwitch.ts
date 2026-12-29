import type { Confirmation } from '#vscode/features/graph/view/types/confirmation';
import type {
  AskedChoices,
  Namesake,
} from '#vscode/features/graph/view/types/asked';
import { named } from '#vscode/features/graph/view/lib/words/named';
import { namesakeTold } from './namesakeTold';
import { namesakeWays } from './namesakeWays';

/**
 * Makes what the question says about a switch to the local branch that has the name of a remote one. What a pull would bring is
 * known only of a branch that follows the remote one, so it is offered for no other.
 */
export function namesakeSwitch(
  namesake: Namesake,
): Pick<
  Confirmation<unknown, AskedChoices['switch-branch']>,
  'changes' | 'options' | 'ways'
> {
  const { follows, of } = namesake;
  return follows === of
    ? {
        changes: [`You have this branch already. It follows ${named(of)}`],
        options: [
          { choice: { pullsAfter: true }, label: 'Pull after the switch' },
        ],
      }
    : {
        changes: [
          `You have this branch already. It ${namesakeTold(namesake)}, so nothing is pulled`,
        ],
        options: [],
        ways: namesakeWays(namesake, 'switch-branch'),
      };
}
