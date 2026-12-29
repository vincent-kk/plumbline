import { element, icon } from '#vscode/tools/page-kit/elements';
import type { Reviewing } from '../../types/reviewing';
import { switchOffer } from '../words/switchOffer';

/**
 * Draws the icon that checks out the branch of the pull request. While it would do nothing it stays in its place and says
 * why. It can have the focus then too, since a press must not take the focus from the page.
 * @returns Nothing before it is known what is checked out.
 */
export function drawSwitchButton({
  model: { branch },
  pull,
  say,
}: Reviewing): readonly HTMLElement[] {
  const offer = branch && switchOffer(branch);
  if (offer === undefined) {
    return [];
  }
  const { isOpen, label } = offer;
  const { number } = pull.about;
  const made = element(
    'button',
    {
      ...{ class: 'plain', title: label, label },
      ...(isOpen && {
        onPress: () => say({ kind: 'branch', number, act: 'switch' }),
      }),
    },
    icon('git-branch'),
  );
  made.dataset.key = 'branch';
  if (!isOpen) {
    made.setAttribute('aria-disabled', 'true');
  }
  return [made];
}
