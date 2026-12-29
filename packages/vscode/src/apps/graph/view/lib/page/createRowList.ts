import { GRAPH_WORDS } from '../../constants/presentation';
import { ROW_HEIGHT } from '../../constants/sizes';
import type { PlacedRows } from '../../types/placedRows';
import type { Gap, RowRange } from '../../types/rowPlace';
import { drawnRange } from '../rows/drawnRange';
import { rowAt } from '../rows/rowAt';
import { rowTop } from '../rows/rowTop';
import { drawLanes } from './drawLanes';
import { element, setText } from '#vscode/tools/page-kit/elements';

/** What the list asks of the graph it shows. */
export interface RowListNeeds {
  /** Writes a row into an element that may have held another one. */
  readonly fill: (row: number, made: HTMLElement) => void;
  /** Hears which rows are drawn now, to read their texts. */
  readonly onDrawn: (range: RowRange) => void;
}

/** The rows of the graph, of which only those near the ones in sight are on the page. */
export interface RowList {
  /** What scrolls and has the focus. */
  readonly root: HTMLElement;
  /** What holds the rows, as high as all of them. */
  readonly space: HTMLElement;
  /** Draws what is missing, as after more rows came or after a scroll. */
  update(): void;
  /** Draws everything again, as after another size or theme. */
  redraw(): void;
  /** Writes one row again when it is on the page. */
  refill(row: number): void;
  /** Calls back with each row on the page. */
  forDrawn(change: (row: number, made: HTMLElement) => void): void;
  setWidth(graphWidth: number): void;
  /** Makes room under a row, or takes it away. */
  setGap(gap?: Gap): void;
  /** Shows a text below the last row. */
  setFoot(text?: string): void;
  /** Scrolls only when the row is not in sight. One that nothing can scroll out from behind a cover moves down with all. */
  reveal(row: number): void;
  /** Takes the height of what lies over the first rows in sight; 0 once nothing does. */
  cover(height: number): void;
  topOf(row: number): number;
  rowAt(top: number): number;
  /** The row that an event was about. */
  rowOf(target: EventTarget | null): number | undefined;
}

const PREFIX = 'row-';
const NONE: RowRange = { from: 0, to: 0 };

/**
 * Creates the list, empty until `update` is called on the page.
 * @param current - Gives the rows as they are now; `redraw` is needed once they are others.
 */
export function createRowList(
  current: () => PlacedRows,
  { fill, onDrawn }: RowListNeeds,
): RowList {
  const drawn = new Map<number, HTMLElement>();
  let range = NONE;
  let width = 0;
  let gap: Gap | undefined;
  let covered = 0;
  const canvas = element('canvas', {});
  canvas.setAttribute('aria-hidden', 'true');
  const foot = element('p', { class: 'foot' });
  const space = element('div', { class: 'space' }, canvas);
  const root = element(
    'div',
    { class: 'rows', role: 'listbox', label: GRAPH_WORDS.list },
    space,
  );
  root.tabIndex = 0;
  root.setAttribute('aria-multiselectable', 'true');

  const put = (row: number, made: HTMLElement) => {
    made.id = PREFIX + row;
    made.style.top = `${rowTop(row, gap)}px`;
    // Used again, the elements are not in the order of the rows, so each tells its place.
    made.setAttribute('aria-posinset', String(row + 1));
    made.setAttribute('aria-setsize', String(current().count));
    fill(row, made);
    drawn.set(row, made);
  };
  let told = 0;
  const fit = () => {
    if (told !== current().count) {
      told = current().count;
      drawn.forEach((made) => made.setAttribute('aria-setsize', String(told)));
    }
    const height = rowTop(current().count, gap);
    foot.style.top = `${height}px`;
    space.style.height = `${height + (foot.isConnected ? ROW_HEIGHT : 0)}px`;
  };
  const update = () => {
    fit();
    const { clientHeight: height, scrollTop } = root;
    const next = drawnRange({ height, scrollTop }, current().count, range, gap);
    if (next === range) {
      return;
    }
    range = next;
    const spare = [...drawn].filter(
      ([row]) => row < range.from || row >= range.to,
    );
    spare.forEach(([row]) => drawn.delete(row));
    for (let row = range.from; row < range.to; row++) {
      if (!drawn.has(row)) {
        const made =
          spare.pop()?.[1] ??
          element('div', { class: 'row line', role: 'option' });
        put(row, made);
        if (!made.isConnected) {
          space.append(made);
        }
      }
    }
    spare.forEach(([, made]) => made.remove());
    drawLanes(canvas, current(), range, width, gap);
    onDrawn(range);
  };
  const redraw = () => {
    range = NONE;
    [...drawn].forEach(([row, made]) => {
      if (row < current().count) {
        put(row, made);
      } else {
        drawn.delete(row);
        made.remove();
      }
    });
    update();
  };
  root.addEventListener('scroll', update, { passive: true });
  return {
    ...{ root, space, update, redraw },
    refill: (row) => {
      const made = drawn.get(row);
      if (made !== undefined) {
        fill(row, made);
      }
    },
    forDrawn: (change) => drawn.forEach((made, row) => change(row, made)),
    setWidth: (graphWidth) => {
      width = graphWidth;
      if (range.to > range.from) {
        drawLanes(canvas, current(), range, width, gap);
      }
    },
    setGap: (next) => {
      gap = next;
      redraw();
    },
    setFoot: (text) => {
      setText(foot, text ?? '');
      if (text === undefined) {
        foot.remove();
      } else {
        space.append(foot);
      }
      fit();
    },
    reveal: (row) => {
      const top = rowTop(row, gap);
      const { clientHeight, scrollTop } = root;
      const isAbove = top < scrollTop + covered;
      if (isAbove || top + ROW_HEIGHT > scrollTop + clientHeight) {
        root.scrollTop = top - clientHeight / 3;
      }
      if (top < covered) {
        root.style.marginTop = `${covered}px`;
        covered = 0;
      }
      update();
    },
    cover: (height) => {
      covered = height;
      if (root.style.marginTop !== '') {
        const { offsetTop } = root;
        root.style.marginTop = '';
        // The rows stay where they are on the screen as far as they can.
        root.scrollTop -= offsetTop - root.offsetTop;
      }
    },
    topOf: (row) => rowTop(row, gap),
    rowAt: (top) => rowAt(top, gap),
    rowOf: (target) => {
      const made = target instanceof Element ? target.closest('.row') : null;
      return made === null ? undefined : Number(made.id.slice(PREFIX.length));
    },
  };
}
