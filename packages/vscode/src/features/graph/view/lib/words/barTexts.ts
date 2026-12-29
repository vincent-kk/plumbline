import type { GraphHead } from '@plumbline/core/features/graph/data';
import { BAR_WORDS } from '../../constants/barWords';
import { counted } from './counted';
import { headName } from './headName';
import { named } from './named';

/** What a button of the bar says. */
interface ButtonText {
  readonly title: string;
  /** Whether there are commits for it, which a dot on the icon tells; the title has their number. */
  readonly isWaiting: boolean;
}

/**
 * Tells what can be done with the branch that is checked out.
 * @param head - Missing until the references were read.
 * @param distance - How far the branch is from the one it follows; missing when that is not known.
 * @param gone - The whole name of what it follows, when the remote has that no more.
 */
export function barTexts(
  head: GraphHead | undefined,
  distance: { readonly ahead: number; readonly behind: number } | undefined,
  gone?: string,
): {
  readonly isOnBranch: boolean;
  readonly pull: ButtonText;
  readonly push: ButtonText;
  /** Whether there is a commit to go to. */
  readonly isSomewhere: boolean;
  readonly goTo: string;
} {
  const { ahead = 0, behind = 0 } = distance ?? {};
  const obstacle = BAR_WORDS.obstacles[head?.kind ?? 'unread'];
  const isOnBranch = obstacle === undefined;
  const textOf = (word: string, commits: number): ButtonText => {
    const about = commits > 0 ? `${word} ${counted(commits, 'commit')}` : word;
    return {
      title: isOnBranch ? about : `${word}: ${obstacle}`,
      isWaiting: isOnBranch && commits > 0,
    };
  };
  const isSomewhere = head !== undefined && head.kind !== 'unborn';
  const pull = textOf(BAR_WORDS.pull, behind);
  const why = `${BAR_WORDS.pull}: ${named(gone ?? '')} ${BAR_WORDS.goneUpstream}`;
  return {
    ...{ isOnBranch, isSomewhere },
    pull: isOnBranch && gone !== undefined ? { ...pull, title: why } : pull,
    push: textOf(BAR_WORDS.push, ahead),
    goTo: isSomewhere
      ? `${BAR_WORDS.goTo} ${headName(head)}`
      : textOf(BAR_WORDS.goToHead, 0).title,
  };
}
