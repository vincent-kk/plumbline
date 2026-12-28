import type { GraphRefs } from '@apps/graph/data';
import type { MenuItem } from '@apps/graph/view/types/menuItem';
import type { NameOf } from '@apps/graph/view/types/nameOf';
import type { Point } from '@apps/graph/view/types/point';
import type { RefLabel } from '@apps/graph/view/types/refLabel';
import { BAR_WORDS } from '@apps/graph/view/constants/barWords';
import type { Chosen } from '../../model/chosenAt';
import type { GraphModel } from '../../model/createGraphModel';
import { defaultRemote } from '../../model/defaultRemote';
import type { MovingNeeds } from '../../operations/menus/movingItems';
import { rowMenu, type RowMenuNeeds } from '../../operations/menus/rowMenu';
import { headName } from '../../words/headName';
import type { CommitDetails } from '../createCommitDetails';
import type { Speaker } from '@apps/graph/view/types/speaker';
import { openMenu } from '../openMenu';

/** What the menus are about, and what their entries do. */
export interface MenusNeeds extends Pick<RowMenuNeeds, 'ask' | 'copy'> {
  readonly model: GraphModel;
  /** The references as they were told last. */
  readonly refs: () =>
    | { readonly refs: GraphRefs; readonly remotes: readonly string[] }
    | undefined;
  /** What a menu on a row is about, as it is now. */
  readonly chosen: (row: number) => Chosen | undefined;
  readonly movingOf: (commits: readonly string[]) => MovingNeeds;
  readonly compare: CommitDetails['compare'];
  readonly nameOf: NameOf;
  readonly say: Speaker['say'];
  readonly hint: (text: string) => void;
  /** Takes the focus when a menu closes that says of no other place. */
  readonly onLeave: () => void;
}

/** The menus of the page, of which one is open at a time. */
export interface Menus {
  openAt(items: readonly MenuItem[], point: Point, onLeave?: () => void): void;
  /** Opens the menu of a row, or of one of its references. */
  showRow(row: number, label: RefLabel | undefined, point: Point): void;
  /** Opens the pull request of a commit. */
  openPull(id: string): void;
  /** Closes what is open, and forgets the commit that was marked, as for another repository. */
  forget(): void;
}

/** Creates them. */
export function createMenus(page: HTMLElement, needs: MenusNeeds): Menus {
  const { hint, model, nameOf } = needs;
  let close: () => void = () => undefined;
  /** The id of the commit that another one can be compared with. */
  let marked: string | undefined;
  const openAt: Menus['openAt'] = (items, point, onLeave = needs.onLeave) => {
    close = openMenu(page, items, point, onLeave);
  };
  const openPull = (id: string) => {
    const { shown } = model;
    const row = shown?.rowOf(id);
    if (shown !== undefined && row !== undefined) {
      const { graph, hostRow } = shown;
      needs.say({ kind: 'open-pull', graph, row: hostRow(row) });
    } else {
      hint(BAR_WORDS.gone);
    }
  };
  return {
    ...{ openAt, openPull },
    showRow: (row, label, point) => {
      // Told once: every entry is about these commits, whatever the graph is by the time of the press.
      const about = needs.chosen(row);
      if (about === undefined) {
        return;
      }
      const told = needs.refs();
      const items = rowMenu(model, about, label, {
        ...{ copy: needs.copy, ask: needs.ask },
        compare: {
          ...(marked !== undefined && { marked }),
          onMark: (id) => {
            marked = id;
          },
          onCompare: (id, other) => {
            if (!needs.compare(id, other)) {
              hint(BAR_WORDS.gone);
            }
          },
          nameOf,
        },
        remote: told ? defaultRemote(told.refs, told.remotes) : '',
        ...{ ...needs.movingOf(about.commits), onPull: openPull },
        current: told ? headName(told.refs.head) : '',
      });
      openAt(items, point);
    },
    forget: () => {
      close();
      marked = undefined;
    },
  };
}
