import { ROW_HEIGHT } from '../../constants/sizes';
import type { RowPlace, RowRange } from '../../types/listed';
import { rowsInSight } from '../model/rows/rowsInSight';
import { moveInRows } from './moveInRows';

/** A row of a long list, which is drawn only near the ones in sight. */
export interface ListRow extends RowPlace {
  /** Names it on the whole page, also after a new drawing. */
  readonly key: string;
  readonly isPicked: boolean;
  /** Its place among those beside it, from 1, and how many these are, for a screen reader. */
  readonly place: number;
  readonly among: number;
  readonly draw: () => HTMLElement;
}

/** The lists that can have thousands of rows. */
export type LongList = 'commits' | 'files';

/**
 * Takes the rows of a list, of which those in sight are drawn once the page stands.
 * @param space - Holds the rows and nothing else. What it stands in scrolls.
 */
export type FillList = (
  list: LongList,
  space: HTMLElement,
  rows: readonly ListRow[],
) => void;

/** The rows of a long list, of which only those near the ones in sight are on the page. */
export interface RowsInSight {
  readonly hasRows: boolean;
  /**
   * Draws them, once the list stands on the page and is scrolled to its place.
   * @param before - The keys of the rows that Tab reached before.
   */
  settle(before: ReadonlySet<string>): void;
  /** Gives the row that an element is, or -1. */
  placeOf(one: Element | null): number;
  /** Gives a row the focus; the last one when there are not so many. */
  focus(place: number, options?: FocusOptions): void;
}

/**
 * Creates them. The row that Tab reaches and the picked one are always on the page: the focus and a way to the picked row
 * would else be lost by a scroll.
 * @param space - Holds the rows and nothing else. What it stands in scrolls.
 */
export function createRowsInSight(
  space: HTMLElement,
  rows: readonly ListRow[],
): RowsInSight {
  const drawn = new Map<number, HTMLElement>();
  const picked = rows.findIndex(({ isPicked }) => isPicked);
  let range: RowRange = { from: 0, to: 0 };
  let stop = Math.max(0, picked);
  space.style.height = `${rows.length * ROW_HEIGHT}px`;

  const drawRow = (at: number, row: ListRow) => {
    const made = row.draw();
    made.dataset.key = row.key;
    made.tabIndex = at === stop ? 0 : -1;
    made.style.top = `${at * ROW_HEIGHT}px`;
    made.setAttribute('aria-posinset', String(row.place));
    made.setAttribute('aria-setsize', String(row.among));
    if (row.level > 0) {
      made.setAttribute('aria-level', String(row.level));
    }
    if (row.isOpen !== undefined) {
      made.setAttribute('aria-expanded', String(row.isOpen));
    }
    return made;
  };
  /** Draws what is missing in the order of the rows, by which a screen reader goes, and leaves the others where they are. */
  const fill = () => {
    const wanted = new Set([stop, picked]);
    for (let at = range.from; at < range.to; at++) {
      wanted.add(at);
    }
    drawn.forEach((made, at) => {
      if (!wanted.has(at)) {
        drawn.delete(at);
        made.remove();
      }
    });
    let next = space.firstElementChild;
    for (const at of [...wanted].sort((one, other) => one - other)) {
      const there = drawn.get(at);
      const row = rows[at];
      if (there !== undefined) {
        next = there.nextElementSibling;
      } else if (row !== undefined) {
        const made = drawRow(at, row);
        drawn.set(at, made);
        space.insertBefore(made, next);
      }
    }
  };
  const update = () => {
    const scroller = space.parentElement;
    if (scroller === null) {
      return;
    }
    const top =
      scroller.getBoundingClientRect().top - space.getBoundingClientRect().top;
    const sight = { top, height: scroller.clientHeight };
    const next = rowsInSight(sight, rows.length, range);
    if (next !== range) {
      range = next;
      fill();
    }
  };
  const stopAt = (at: number) => {
    drawn.get(stop)?.setAttribute('tabindex', '-1');
    stop = at;
    drawn.get(stop)?.setAttribute('tabindex', '0');
  };
  const placeOf = (one: Element | null) =>
    [...drawn].find(([, made]) => made === one)?.[0] ?? -1;
  const focus = (place: number, options?: FocusOptions) => {
    stopAt(Math.min(place, rows.length - 1));
    fill();
    drawn.get(stop)?.focus(options);
  };
  moveInRows(space, { places: () => rows, placeOf, focus });
  space.addEventListener('focusin', ({ target }) => {
    const at = target instanceof Element ? placeOf(target) : -1;
    if (at >= 0) {
      stopAt(at);
    }
  });
  return {
    hasRows: rows.length > 0,
    settle: (before) => {
      const same = rows.findIndex(({ key }) => before.has(key));
      stop = same < 0 ? stop : same;
      update();
      const scroller = space.parentElement;
      if (scroller !== null) {
        scroller.addEventListener('scroll', update, { passive: true });
        const sizes = new ResizeObserver(() => {
          // A list that a new drawing took away is told that it has no size.
          if (space.isConnected) {
            update();
          } else {
            sizes.disconnect();
          }
        });
        sizes.observe(scroller);
      }
    },
    placeOf,
    focus,
  };
}
