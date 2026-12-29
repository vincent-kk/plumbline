import type { Operations } from '@plumbline/core/features/graph/actions';
import type { OutcomeButton } from '#vscode/features/graph/view/types/outcome';
import { cleanName } from '@plumbline/core/tools/safe-text';
import { named } from '../../words/named';
import type { Told } from '../doneTexts';

/** A longer name leaves no room for the text beside the button; the text has it too. */
const MOST = 60;

/**
 * Says of a pull that the remote has no such branch any more. Its name stays here until the user presses the button: some
 * commits can be led to by nothing else.
 */
export function goneTold(
  { commit, ref }: NonNullable<Operations['pull']['done']['gone']>,
  { name, remote }: Operations['pull']['facts']['from'],
): Told {
  // Its name here, which is what the button removes.
  const short = cleanName(ref.replace(/^refs\/remotes\//, ''));
  const button = {
    label: `Remove ${short.length > MOST ? 'It' : short} Here`,
  };
  const buttons: readonly OutcomeButton[] =
    commit === undefined
      ? []
      : [
          {
            ...button,
            act: {
              ...{ kind: 'operation', operation: 'forget-remote-branch' },
              ...{ ref, commit },
            },
          },
        ];
  return {
    text: `${named(name)} is no longer on ${named(remote)}, so there is nothing to pull`,
    buttons,
    isNews: true,
  };
}
