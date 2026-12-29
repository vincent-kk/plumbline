import { cleanName } from '@plumbline/core/tools/safe-text';
import type {
  MenuEntry,
  MenuItem,
} from '#vscode/features/graph/view/types/menuItem';
import type {
  MenuNeeds,
  MenuRow,
} from '#vscode/features/graph/view/types/menuNeeds';
import type { MenuPull } from '../../model/createMenuPull';
import { divided } from './divided';
import { operationsOn } from './operationsOn';
import { pullEntry } from './pullEntry';
import { refMenu } from './refMenu';

/** What the menu of a commit has besides operations and copies. */
export interface CommitExtras {
  /** What compares it. */
  readonly extra: readonly MenuItem[];
  readonly pull: Pick<MenuPull, 'follow' | 'lookUp' | 'open'>;
}

/**
 * Makes the menu of a commit, with that of each of its references behind the name. A stash has only
 * its own. The pull request is looked for once the menu is drawn, and its entry is there from the beginning.
 * @param first - What moves the commit, when it can be moved.
 */
export function commitMenu(
  { id, isOwn, isStash, labels, subject }: MenuRow,
  remote: string,
  first: readonly MenuItem[],
  needs: MenuNeeds,
  { extra, pull }: CommitExtras,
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
  const acts = {
    onLookUp: pull.lookUp,
    onOpen: (number: number) => pull.open(id, number),
  };
  const pullItem: MenuEntry = {
    ...pullEntry({ kind: 'waiting' }, acts),
    follows: (show) => pull.follow(id, (known) => show(pullEntry(known, acts))),
  };
  return divided(
    ...[first, of('begin'), of('apply'), extra],
    [
      pullItem,
      copy('Copy Commit ID', id),
      ...(subject === undefined ? [] : [copy('Copy Commit Title', subject)]),
    ],
    labels.map((label) => ({
      ...{ label: cleanName(label.name), icon: label.icon },
      opens: () => refMenu(label, id, remote, needs),
    })),
  );
}
