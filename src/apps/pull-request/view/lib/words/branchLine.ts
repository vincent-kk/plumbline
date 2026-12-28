import { TEXTS } from '../../constants/texts';
import type { BranchShown } from '../../types/told';

/** A name that is drawn as in the graph, so that it is known for one. */
export interface NameLabel {
  readonly name: string;
  readonly icon: 'git-branch' | 'git-commit';
}

/** What the line for the branch says: words of ours, and names that can be cut. */
export interface BranchLine {
  readonly words: string;
  readonly label: NameLabel;
  /** Whether git is at it. */
  readonly isBusy: boolean;
  /** What the button beside it does; missing when there is nothing known to go back to. */
  readonly button?: LineButton;
}

/** The button of the line. That for a stop is an icon alone, whose name only the pointer and a screen reader are told. */
export type LineButton =
  | { readonly act: 'stop'; readonly name: string }
  | {
      readonly act: 'back';
      readonly name: string;
      readonly words: string;
      /** Where it leads. */
      readonly label: NameLabel;
    };

const TEXT = TEXTS.branchLine;
const branch = (name: string): NameLabel => ({ name, icon: 'git-branch' });

/**
 * Tells what the line for the branch says: where git goes while it is at it, and where the user is on the branch of the
 * pull request.
 * @returns Nothing while something else is checked out, which is nothing special, or nothing is known.
 */
export function branchLine({
  button,
  isSwitching,
}: Pick<BranchShown, 'button' | 'isSwitching'>): BranchLine | undefined {
  if (button === undefined) {
    return undefined;
  }
  if (button.act === 'none') {
    return { words: TEXT.on, label: branch(button.on), isBusy: false };
  }
  const { act, to } = button;
  const isCommit = act === 'back' && button.isCommit === true;
  const target = isCommit
    ? ({ name: to, icon: 'git-commit' } as const)
    : branch(to);
  if (isSwitching) {
    return {
      ...{ words: TEXT[act], label: target, isBusy: true },
      button: { act: 'stop', name: `${TEXTS.branch.stop} “${to}”` },
    };
  }
  return act === 'back'
    ? {
        ...{ words: TEXT.on, label: branch(button.on), isBusy: false },
        button: {
          ...{ act, words: TEXTS.branch.back, label: target },
          name: `${TEXTS.branch.back} “${to}”`,
        },
      }
    : undefined;
}
