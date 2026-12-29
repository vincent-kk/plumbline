import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import type { AskedOrder } from '#vscode/features/graph/view/types/asked';
import type { Speaker } from '#vscode/features/graph/view/types/speaker';
import { chosenAt, type Chosen } from '../../model/chosenAt';
import { createArranging, type Arranging } from '../../model/createArranging';
import type { GraphModel } from '../../model/createGraphModel';
import { createPicks, type Picks } from '../../model/createPicks';
import type { PickWay } from '../../model/pickRows';
import {
  movingItems,
  type MovingNeeds,
} from '../../operations/menus/movingItems';
import { createHeadLine, type HeadLine } from '../createHeadLine';
import type { RowList } from '../createRowList';
import { dragCommits, type Dragging } from '../dragCommits';
import { showPick } from '../showPick';

/** What picking is about, and what it has the page do. */
export interface PickingNeeds {
  readonly model: GraphModel;
  readonly say: Speaker['say'];
  /** The key that picks one more, as it is written on this system. */
  readonly commandKey: string;
  /** Called when several commits are picked, about which no details can tell. */
  readonly onSeveral: () => void;
  /** Gets the new order of commits that were joined or moved, and what to call when nothing comes of it. */
  readonly onPlan: (order: AskedOrder, onLeft?: () => void) => void;
  /** Says why nothing was done. */
  readonly hint: (text: string) => void;
  /** Whether a rewrite runs, which takes the old commits away itself. */
  readonly isRewriting: () => boolean;
}

/** Picks commits, and joins and moves them by a menu, a key, a button or a drag. */
export interface Picking {
  readonly picks: Picks;
  /** The line over the names of the columns, which tells of it. */
  readonly line: Pick<HeadLine, 'root'>;
  /** Picks a row in one of the ways, or says why not. */
  pick(row: number, way: PickWay): void;
  /** Picks a row alone and brings it on the screen. */
  go(row: number): void;
  /** What a menu, a key, a button or a drag on a row is about, as it is now. */
  chosen(row: number): Chosen | undefined;
  movingOf(commits: readonly string[]): MovingNeeds;
  readonly move: Arranging['move'];
  readonly hasDragged: Dragging['hasDragged'];
  /** Finds what is picked again, and says when some of it is gone. */
  settle(): void;
  /** Lets go of all but the row of the keys: the others are other commits after a rewrite. */
  narrow(): void;
  /** Lets go of a drag, and of what is picked, as for another repository. */
  reset(): void;
}

/** Creates it, with nothing picked. */
export function createPicking(
  page: HTMLElement,
  list: RowList,
  needs: PickingNeeds,
): Picking {
  const { hint, model, say } = needs;
  const { root: scroller, space } = list;
  const own = () => model.shown?.own ?? [];
  const chosen = (row: number) =>
    model.shown && chosenAt(model.shown, picks.picked, row);
  const picks = createPicks(
    () => model.shown,
    () => {
      list.forDrawn((row, made) => showPick(made, picks.of(row)));
      const at = picks.picked?.row;
      if (at === undefined) {
        scroller.removeAttribute('aria-activedescendant');
      } else {
        scroller.setAttribute('aria-activedescendant', `row-${at}`);
      }
    },
    (rows) => {
      const { shown } = model;
      if (shown !== undefined) {
        const picked = rows.map(shown.hostRow).filter((row) => row >= 0);
        say({ kind: 'select', graph: shown.graph, rows: picked });
      }
      if (rows.length > 1) {
        needs.onSeveral();
      }
      showPicks();
    },
  );
  const line = createHeadLine(
    () => {
      if (picks.picked !== undefined) {
        picks.pick(picks.picked.row);
      }
      scroller.focus();
    },
    () => scroller.focus(),
  );
  const arranging = createArranging({
    shown: () => model.shown,
    onPlan: needs.onPlan,
    onRefused: (why) => {
      showPicks();
      hint(why === 'gone' ? BAR_WORDS.someGone : BAR_WORDS.notTogether);
    },
  });
  const movingOf = (commits: readonly string[]): MovingNeeds => ({
    commandKey: needs.commandKey,
    onSquash: () => arranging.squash(commits),
    onMove: (by) => arranging.move(commits, by),
  });
  /** Shows how many are picked, with buttons that are about these and no others. */
  const showPicks = () => {
    const [first] = picks.picked?.rows ?? [];
    const all = first === undefined ? undefined : chosen(first);
    const { commits = [], rows = [] } = all ?? {};
    line.showPicked(rows.length, movingItems(own(), rows, movingOf(commits)));
  };
  const { cancel, hasDragged } = dragCommits(page, scroller, space, {
    // Rows that are placed anew may be others; those that only come below are not.
    version: () => model.shown?.placed,
    onLost: () => hint(BAR_WORDS.dragLost),
    ...{ own, rowOf: list.rowOf, topOf: list.topOf, rowAt: list.rowAt },
    onDrop: arranging.arrange,
    remember: picks.remember,
    changes: arranging.changes,
    movingWith: (row) => chosen(row)?.rows ?? [row],
    titleOf: (row) => model.factsOf(row).words?.subject ?? '',
  });
  return {
    ...{ picks, line, chosen, movingOf, hasDragged, move: arranging.move },
    pick: (row, way) => {
      if (!picks.pick(row, way)) {
        hint(BAR_WORDS.notTogether);
      }
    },
    go: (row) => {
      picks.pick(row);
      list.reveal(row);
    },
    settle: () => {
      const isLess = picks.settle();
      showPicks();
      if (isLess && !needs.isRewriting()) {
        hint(BAR_WORDS.someGone);
      }
    },
    narrow: () => {
      picks.narrow();
      showPicks();
    },
    reset: () => {
      cancel();
      picks.clear();
      line.clear();
    },
  };
}
