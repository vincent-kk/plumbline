import type { GraphColumns, PageMessage } from '@apps/graph/host';
import { ROW_FLAG } from '@apps/graph/data/constants/rowFlag';
import { BAR_WORDS } from '../../constants/barWords';
import { labelRoom } from '../labels/labelRoom';
import type { GraphModel } from '../model/createGraphModel';
import { createPlacedRows } from '../rows/createPlacedRows';
import { detailsHeight } from '../rows/detailsHeight';
import { firstScroll } from '../rows/firstScroll';
import { createColumns, type ColumnWidths } from './createColumns';
import { createRowList, type RowList } from './createRowList';
import { element } from '@tools/page-kit/elements';
import { fillChangesRow } from './fillChangesRow';
import { fillRow } from './fillRow';
import { readLineColors, type LaneInks } from './readLineColors';
import type { Point } from '@apps/graph/view/types/point';

type Visible = Omit<
  Extract<PageMessage, { readonly kind: 'visible' }>,
  'token' | 'request'
>;

/** A commit and where it is on the screen. */
export interface KeptPlace {
  readonly id: string;
  /** How far below the edge its row begins, in pixels; negative above it. */
  readonly below: number;
}

/** What the rows need from the page. */
export interface RowsNeeds {
  readonly model: GraphModel;
  /** Writes what the page knows of a row besides its commit. */
  readonly mark: (row: number, made: HTMLElement) => void;
  readonly onVisible: (visible: Visible) => void;
  /** Hears the widths of the columns that the user chose. */
  readonly onWidths: (widths: ColumnWidths) => void;
}

/** The rows of the shown graph under the names of the columns. */
export interface RowsView {
  readonly root: HTMLElement;
  readonly list: RowList;
  /** What holds the names of the columns; something else may lie over them. */
  readonly head: HTMLElement;
  /** Draws the first rows, where `HEAD` is in sight. */
  begin(): void;
  /** Draws rows that came below the others. */
  more(): void;
  /** Gives what is at the top; nothing where the graph is not scrolled, since it stays there. */
  place(open?: string): readonly KeptPlace[];
  /**
   * Draws rows that are elsewhere now, and leaves what was at the top where it was.
   * @param kept - As `place` gave it before.
   */
  moved(kept: readonly KeptPlace[]): void;
  showColumns(columns: GraphColumns): void;
  /** Empties it for another repository. */
  clear(): void;
  /** Draws everything in the colors of another theme. */
  redraw(): void;
  /** Gives where a menu for a row is put when no pointer tells. */
  pointAt(row: number): Point;
}

const NO_ROWS = createPlacedRows(undefined, false);

/** Creates the view without a row. */
export function createRowsView({
  mark,
  model,
  onVisible,
  onWidths,
}: RowsNeeds): RowsView {
  const placed = () => model.shown?.placed ?? NO_ROWS;
  const empty = element('p', { class: 'empty' }, BAR_WORDS.empty);

  /** Whether the host was told last that the first commit is in sight. */
  let isTopTold = true;
  const tellVisible = () => {
    const { shown } = model;
    const { offset } = placed();
    if (shown === undefined || placed().count === offset) {
      return;
    }
    const { clientHeight, scrollTop } = scroller;
    const last = placed().count - 1;
    const first = Math.max(offset, Math.min(last, list.rowAt(scrollTop)));
    const end = Math.min(last, list.rowAt(scrollTop + clientHeight));
    isTopTold = first === offset;
    onVisible({
      ...{ kind: 'visible', graph: shown.graph },
      first: shown.hostRow(first),
      last: shown.hostRow(Math.max(first, end)),
    });
  };
  /** The colors of the lines, read once for each theme and not for each row. */
  let inks: LaneInks | undefined;
  /** How many references a row names. Read when a width changes, since a row that asks makes the browser measure. */
  let room = 1;
  const list = createRowList(placed, {
    fill: (row, made) => {
      inks ??= readLineColors();
      const { colorOf, lineOf } = placed();
      const color = colorOf(lineOf(row));
      made.style.setProperty('--line', inks.lines[color] ?? null);
      made.style.setProperty('--on-line', inks.onLines[color] ?? null);
      if (row < placed().offset) {
        fillChangesRow(made, model.changes);
      } else {
        fillRow(made, model.factsOf(row), room);
      }
      mark(row, made);
    },
    onDrawn: tellVisible,
  });
  const { root: scroller, space } = list;
  // A short scroll draws no other rows, and the host has to know whether anything holds the screen in its place.
  scroller.addEventListener(
    'scroll',
    () => {
      const isTop = list.rowAt(scroller.scrollTop) <= placed().offset;
      if (isTop !== isTopTold) {
        tellVisible();
      }
    },
    { passive: true },
  );
  const columns = createColumns({ onGraph: list.setWidth, onWidths });
  /** Gives whether the rows name more or fewer references than before. */
  const fitLabels = () => {
    const before = room;
    room = labelRoom(scroller.clientWidth, columns.title.offsetWidth);
    return room !== before;
  };
  /** Fits what is around the rows to how many there are. */
  const fit = () => {
    const { count, flagsOf, offset, width } = placed();
    columns.fitLanes(width);
    const isWhole = model.shown?.isWhole ?? false;
    const isCut = isWhole && (flagsOf(count - 1) & ROW_FLAG.parentsMissing) > 0;
    list.setFoot(isCut ? BAR_WORDS.cut : undefined);
    if (isWhole && count === offset) {
      space.append(empty);
    } else {
      empty.remove();
    }
  };
  new ResizeObserver(() => {
    if (scroller.isConnected && scroller.clientWidth > 0) {
      columns.fitList(scroller.clientWidth);
      fitLabels();
      list.redraw();
    }
  }).observe(scroller);
  new ResizeObserver(() => {
    if (fitLabels()) {
      list.redraw();
    }
  }).observe(columns.title);

  const head = element('div', { class: 'heads' }, columns.root);
  const root = element('div', { class: 'list' }, head, scroller);
  return {
    ...{ head, root },
    showColumns: ({ author, commit, date, pull, ...widths }) => {
      columns.showWidths(widths);
      root.classList.toggle('no-author', !author);
      root.classList.toggle('no-commit', !commit);
      root.classList.toggle('no-date', !date);
      root.classList.toggle('no-pull', !pull);
    },
    list,
    redraw: () => {
      inks = undefined;
      list.redraw();
    },
    begin: () => {
      columns.fitList(scroller.clientWidth);
      fit();
      fitLabels();
      list.redraw();
      const { headRow = 0 } = placed();
      scroller.scrollTop = firstScroll(headRow, scroller.clientHeight);
      list.update();
    },
    more: () => {
      fit();
      list.update();
    },
    place: (open) => {
      const { clientHeight, offsetWidth, scrollTop } = scroller;
      const { count, idOf, offset } = placed();
      const read = open === undefined ? undefined : model.shown?.rowOf(open);
      const below = read === undefined ? 0 : list.topOf(read) - scrollTop;
      const isSeen =
        below > -detailsHeight(offsetWidth) && below < clientHeight;
      const opened =
        open !== undefined && read !== undefined && isSeen
          ? [{ id: open, below }]
          : [];
      if (scrollTop === 0 || count === offset) {
        return opened;
      }
      const first = Math.max(offset, list.rowAt(scrollTop));
      const last = Math.min(count - 1, list.rowAt(scrollTop + clientHeight));
      const inSight: KeptPlace[] = [];
      for (let row = first; row <= last; row += 1) {
        inSight.push({ id: idOf(row), below: list.topOf(row) - scrollTop });
      }
      return [...opened, ...inSight];
    },
    moved: (kept) => {
      fit();
      const here = kept.find(({ id }) => model.shown?.rowOf(id) !== undefined);
      const row = here && model.shown?.rowOf(here.id);
      list.redraw();
      if (here !== undefined && row !== undefined) {
        const top = list.topOf(row) - here.below;
        // The same place set again would stop a scroll that is still under way.
        if (Math.abs(top - scroller.scrollTop) >= 1) {
          scroller.scrollTop = top;
          list.redraw();
        }
      } else if (kept.length > 0) {
        // Nothing that was in sight is there any more.
        scroller.scrollTop = 0;
        list.redraw();
      }
    },
    clear: () => {
      empty.remove();
      list.setFoot();
      list.setGap();
    },
    pointAt: (row) => {
      const { left, top } = scroller.getBoundingClientRect();
      const lanes = columns.root.firstElementChild?.getBoundingClientRect();
      const under = list.topOf(row + 1) - scroller.scrollTop;
      return { x: lanes?.right ?? left, y: top + under };
    },
  };
}
