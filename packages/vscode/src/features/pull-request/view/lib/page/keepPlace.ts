import type { LongList, RowsInSight } from './createRowsInSight';
import { readTabStops, setTabStops } from './tabStops';

/** Where the focus goes when what had it is gone and nothing stands in its place, in this order. */
const NEXT = [
  'footer input:checked:enabled',
  '.back',
  '.pull.picked',
  'button',
];
/** What scrolls. A text is known by its pull request and the files by their commit, so that others begin at their top. */
const SCROLLS = '.scroll, .commits, .scrolls, .files, .body pre';

const nameOf = (one: HTMLElement) => one.dataset.key ?? one.className;

/** Reads what the user has set in the field for a message besides its text, and gives what sets it in another one. */
const readField = (page: HTMLElement) => {
  const field = page.querySelector('textarea');
  const { selectionEnd = 0, selectionStart = 0, scrollTop = 0 } = field ?? {};
  const height = field?.style.height ?? '';
  return () => {
    const next = field && page.querySelector('textarea');
    next?.style.setProperty('height', height);
    next?.setSelectionRange(selectionStart, selectionEnd);
    next?.scrollTo(0, scrollTop);
  };
};

/**
 * Draws a page anew, and leaves the focus, what is scrolled and a message that is written as they were.
 * An element that names another one by `data-next` leaves the focus to it when it goes.
 * @param lists - The long lists on the page, which `draw` replaces by those of the new drawing. Their rows are drawn here,
 *   once it is known which of them are in sight.
 */
export function keepPlace(
  page: HTMLElement,
  lists: ReadonlyMap<LongList, RowsInSight>,
  draw: () => void,
): void {
  const held = document.activeElement;
  const hadFocus = held !== document.body && page.contains(held);
  const { key, next: heir } = held instanceof HTMLElement ? held.dataset : {};
  const place = lists.get('files')?.placeOf(held) ?? -1;
  const stops = readTabStops(page);
  const scrolls = () => [...page.querySelectorAll<HTMLElement>(SCROLLS)];
  const places = new Map(
    scrolls().map((one) => [
      nameOf(one),
      { left: one.scrollLeft, top: one.scrollTop },
    ]),
  );
  const setField = readField(page);
  draw();
  setField();
  scrolls().forEach((one) => {
    one.scrollTo(places.get(nameOf(one)) ?? { left: 0, top: 0 });
  });
  // Before the focus comes back: a row that is in no order of Tab cannot have it.
  lists.forEach((list) => list.settle(stops));
  setTabStops(page, stops);
  if (!hadFocus) {
    return;
  }
  const keyed = [...page.querySelectorAll<HTMLElement>('[data-key]')];
  const [same] = [key, heir].flatMap(
    (name) => keyed.find((one) => one.dataset.key === name) ?? [],
  );
  // A file that was ticked while viewed ones are hidden leaves its place to the next one.
  const files = lists.get('files');
  if (same === undefined && place >= 0 && files?.hasRows) {
    files.focus(place, { preventScroll: true });
    return;
  }
  const [next] = NEXT.flatMap(
    (one) => page.querySelector<HTMLElement>(one) ?? [],
  );
  (same ?? next)?.focus({ preventScroll: true });
}
