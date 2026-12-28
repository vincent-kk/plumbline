import { ROW_FLAG } from '@apps/graph/data/constants/rowFlag';
import type { MenuItem } from '@apps/graph/view/types/menuItem';
import type { CompareNeeds, MenuNeeds } from '@apps/graph/view/types/menuNeeds';
import type { RefLabel } from '@apps/graph/view/types/refLabel';
import type { GraphModel } from '../../model/createGraphModel';
import type { Chosen } from '../../model/chosenAt';
import { changesMenu } from './changesMenu';
import { commitMenu } from './commitMenu';
import { compareItems } from './compareItems';
import { movingItems, type MovingNeeds } from './movingItems';
import { refMenu } from './refMenu';

/** What the menu of a row needs besides what every menu does. */
export interface RowMenuNeeds extends MenuNeeds, MovingNeeds {
  readonly compare: CompareNeeds;
  /** The remote that a tag goes to; empty without one. */
  readonly remote: string;
  /** Opens the pull request of a commit. */
  readonly onPull: (id: string) => void;
}

/**
 * Gives the menu of a row, of one of its references, or of all commits that were chosen with it.
 * @param chosen - As it was when the menu was opened; every entry is about these and no other.
 */
export function rowMenu(
  { factsOf, shown }: GraphModel,
  { id, row, rows }: Chosen,
  label: RefLabel | undefined,
  needs: RowMenuNeeds,
): readonly MenuItem[] {
  if (shown === undefined || row < shown.placed.offset) {
    return changesMenu(needs);
  }
  const { labels, words } = factsOf(row);
  if (label !== undefined) {
    return refMenu(label, id, needs.remote, needs);
  }
  const moving = movingItems(shown.own, rows, needs);
  if (rows.length > 1) {
    return moving;
  }
  return commitMenu(
    {
      ...{ id, labels },
      ...(words && { subject: words.subject }),
      ...(words?.pull && { pull: words.pull.number }),
      isOwn: shown.own.includes(row),
      isStash: (shown.placed.flagsOf(row) & ROW_FLAG.stash) > 0,
    },
    needs.remote,
    moving,
    needs,
    { extra: compareItems(id, needs.compare), onPull: needs.onPull },
  );
}
