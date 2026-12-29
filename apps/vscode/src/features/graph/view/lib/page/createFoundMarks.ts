import type { Search } from '#vscode/features/graph/host';
import { patternOf } from '#vscode/features/graph/host/lib/search/patternOf';
import { hitsIn } from '../words/hitsIn';

/** The class of a found row, and the highlight that the style of the page names. */
const NAME = 'found';
/** The texts of a row that a search looks into, besides its id. */
const TEXTS = '.subject, .author, .ref > span:not(.codicon)';
/** Fewer letters of an id are not looked for. */
const LEAST_OF_ID = 4;

/** Paints the letters that a search found, in the rows on the page. */
export interface FoundMarks {
  /** Takes the words that are looked for from now on; nothing is painted before the next `mark`. */
  begin(search: Search): void;
  /**
   * Marks a row and paints its letters, or takes both away.
   * @param made - The element of the row as it was written last.
   */
  mark(made: HTMLElement, isFound: boolean): void;
}

const rangeOf = (letters: Text, from: number, to: number) => {
  const range = new Range();
  range.setStart(letters, from);
  range.setEnd(letters, to);
  return range;
};
const lettersOf = (cell: Element | null) =>
  [...(cell?.childNodes ?? [])].find((one) => one instanceof Text);

/** Creates it for the one page of the document. */
export function createFoundMarks(): FoundMarks {
  const painted = new Highlight();
  CSS.highlights.set(NAME, painted);
  const drawn = new WeakMap<HTMLElement, readonly Range[]>();
  let search: Search | undefined;

  const inText = (cell: HTMLElement, pattern: RegExp) => {
    const letters = lettersOf(cell);
    return letters === undefined
      ? []
      : hitsIn(letters.data, pattern).map(([from, to]) =>
          rangeOf(letters, from, to),
        );
  };
  const inId = (made: HTMLElement, text: string) => {
    const letters = lettersOf(made.querySelector('.id'));
    const most = Math.min(letters?.length ?? 0, text.length);
    const isHere =
      text.length >= LEAST_OF_ID &&
      letters?.data.slice(0, most) === text.slice(0, most).toLowerCase();
    return letters && isHere ? [rangeOf(letters, 0, most)] : [];
  };
  const find = (made: HTMLElement) => {
    const pattern = search && patternOf(search);
    if (search === undefined || pattern === undefined) {
      return [];
    }
    const { isPattern, text } = search;
    return [
      ...[...made.querySelectorAll<HTMLElement>(TEXTS)].flatMap((cell) =>
        inText(cell, pattern),
      ),
      ...(isPattern ? [] : inId(made, text)),
    ];
  };
  return {
    begin: (next) => {
      search = next;
    },
    mark: (made, isFound) => {
      made.classList.toggle(NAME, isFound);
      drawn.get(made)?.forEach((range) => painted.delete(range));
      const ranges = isFound ? find(made) : [];
      ranges.forEach((range) => painted.add(range));
      drawn.set(made, ranges);
    },
  };
}
