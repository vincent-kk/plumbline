import { PULL_TEXT } from '@tools/pull-words';
import { cleanName } from '@tools/safe-text';
import { BAR_WORDS } from '@apps/graph/view/constants/barWords';
import type { MenuItem } from '@apps/graph/view/types/menuItem';
import type { MenuNeeds, MenuRow } from '@apps/graph/view/types/menuNeeds';
import { divided } from './divided';
import { operationsOn } from './operationsOn';
import { refMenu } from './refMenu';

/** What the menu of a commit has besides operations and copies. */
export interface CommitExtras {
  /** What compares it. */
  readonly extra: readonly MenuItem[];
  readonly onPull: (id: string) => void;
}

/**
 * Makes the menu of a commit, with that of each of its references behind the name. A stash has only
 * its own.
 * @param first - What moves the commit, when it can be moved.
 */
export function commitMenu(
  { id, isOwn, isStash, labels, pull, subject }: MenuRow,
  remote: string,
  first: readonly MenuItem[],
  needs: MenuNeeds,
  { extra, onPull }: CommitExtras,
): readonly MenuItem[] {
  const stash = labels.find(({ kind }) => kind === 'stash');
  if (isStash && stash !== undefined) {
    return refMenu(stash, id, remote, needs);
  }
  const kind = isOwn ? 'own-commit' : 'commit';
  const of = operationsOn(kind, { commit: id, ref: '', remote }, needs);
  const copy = (label: string, text: string): MenuItem => ({
    ...{ label, icon: 'copy', onPress: () => needs.copy(text) },
  });
  const pullItem: MenuItem = {
    ...{ label: `${BAR_WORDS.openPull} #${pull}`, icon: PULL_TEXT.open.icon },
    onPress: () => onPull(id),
  };
  return divided(
    ...[first, of('begin'), of('apply'), extra],
    [
      ...(pull === undefined ? [] : [pullItem]),
      copy('Copy Commit ID', id),
      ...(subject === undefined ? [] : [copy('Copy Commit Title', subject)]),
    ],
    labels.map((label) => ({
      ...{ label: cleanName(label.name), icon: label.icon },
      opens: () => refMenu(label, id, remote, needs),
    })),
  );
}
