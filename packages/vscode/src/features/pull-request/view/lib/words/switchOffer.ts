import { TEXTS } from '../../constants/texts';
import type { BranchShown } from '../../types/told';

/** What the icon that switches to the branch of a pull request says. */
export interface SwitchOffer {
  /** What a press does, or why it does nothing now. */
  readonly label: string;
  /** Whether a press does something. */
  readonly isOpen: boolean;
}

/**
 * Tells what the icon says. It is there in every state, so that nothing beside it moves and nobody looks for it.
 * @returns Nothing before it is known what is checked out.
 */
export function switchOffer({
  button,
  isSwitching,
}: Pick<BranchShown, 'button' | 'isSwitching'>): SwitchOffer | undefined {
  if (button === undefined) {
    return undefined;
  }
  if (button.act !== 'none' && isSwitching) {
    const words = TEXTS.branchLine[button.act];
    return { label: `${words} “${button.to}”`, isOpen: false };
  }
  return button.act === 'switch'
    ? { label: `${TEXTS.branch.switch} “${button.to}”`, isOpen: true }
    : { label: `${TEXTS.branch.on} “${button.on}”`, isOpen: false };
}
