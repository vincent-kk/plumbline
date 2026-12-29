import type { ToPage } from '#vscode/features/pull-request/host';
import type { BranchShown } from '../../types/told';
import type { PageModel } from './createPageModel';

const isThere = ({ button, isSwitching }: BranchShown) =>
  button !== undefined && button.act !== 'switch' && !isSwitching;

/**
 * Tells what a message means for the arrival on the branch of the pull request, to which the page draws the eye and of which
 * it tells a screen reader, once each time.
 * @param before - What the page knew before the message.
 * @returns `begins` when the branch was just checked out, by whomever, and not when it was so from the first; `ends` when the
 *   user goes elsewhere or sees another page; nothing when neither changes.
 */
export function arrivalAfter(
  message: ToPage,
  { branch, pull }: Pick<PageModel, 'branch' | 'pull'>,
): 'begins' | 'ends' | undefined {
  switch (message.kind) {
    case 'list':
      return 'ends';
    case 'pull':
      return message.pull.about.id === pull?.about.id ? undefined : 'ends';
    case 'branch':
      if (!isThere(message)) {
        return 'ends';
      }
      return branch?.button?.act === 'switch' ? 'begins' : undefined;
    default:
      return undefined;
  }
}
