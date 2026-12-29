import type { HostMessage } from '#vscode/features/graph/host';
import type { Speaker } from '#vscode/features/graph/view/types/speaker';
import { createFinding } from '../../model/createFinding';
import type { GraphModel } from '../../model/createGraphModel';
import { createFindBox, type FindBox } from '../createFindBox';
import { createFoundMarks } from '../createFoundMarks';
import type { RowList } from '../createRowList';

/** How long the results of other words may stand under those that are typed. */
const FOUND_STALE_MS = 150;

/** No words, with which the host ends the search that runs. */
const NOTHING = { text: '', isCaseSensitive: false, isPattern: false };

/** What the search needs of the page. */
export interface SearchNeeds {
  readonly model: Pick<GraphModel, 'shown'>;
  /** The row where the keys are. */
  readonly pickedRow: () => number | undefined;
  readonly say: Speaker['say'];
  /** Picks a row and brings it on the screen. */
  readonly onGo: (row: number) => void;
  /** Hears whether the box is open. */
  readonly onOpen: (isOpen: boolean) => void;
}

/** The search: its box, the rows that were found, and their marks. */
export interface GraphSearch extends Pick<
  FindBox,
  'root' | 'open' | 'searchAgain' | 'limit'
> {
  /** Marks on a row that is drawn what was found in it. */
  mark(row: number, made: HTMLElement): void;
  /** Finds the rows of what was found again after the rows changed. */
  settle(): void;
  takeFound(message: Extract<HostMessage, { readonly kind: 'found' }>): void;
  /** The user is brought to a row, so the one that is found first is not gone to any more. */
  stay(): void;
  /** Ends a search that the host refused. */
  drop(request: number): void;
}

/** Creates it. The box lies over the first rows, so the list keeps the row that is gone to out from behind it. */
export function createSearch(
  {
    cover,
    forDrawn,
    root: scroller,
  }: Pick<RowList, 'root' | 'forDrawn' | 'cover'>,
  { model, onGo, onOpen, pickedRow, say }: SearchNeeds,
): GraphSearch {
  const finding = createFinding(() => model.shown);
  const found = createFoundMarks();
  const mark = (row: number, made: HTMLElement) =>
    found.mark(made, finding.has(row));
  const showFound = () => {
    box.tellFound(finding.placeOf(pickedRow()));
    forDrawn(mark);
  };
  const goFound = (by: 0 | 1 | -1) => {
    const row = finding.step(pickedRow(), by);
    if (row !== undefined) {
      onGo(row);
      showFound();
    }
  };
  const begin = (search: typeof NOTHING) => {
    found.begin(search);
    finding.begin(say({ kind: 'search', search }));
  };
  const box = createFindBox({
    onSearch: (search) => {
      begin(search);
      // Most answers come before that, so that the number does not blink at every letter.
      window.setTimeout(showFound, FOUND_STALE_MS);
    },
    onStep: goFound,
    onClose: () => {
      begin(NOTHING);
      showFound();
      cover(0);
      onOpen(false);
      scroller.focus();
    },
  });
  const { limit, root, searchAgain } = box;
  return {
    ...{ limit, mark, root, searchAgain, stay: finding.stay },
    open: () => {
      const wasOpen = !root.hidden;
      box.open();
      if (!wasOpen) {
        cover(root.offsetHeight);
        onOpen(true);
      }
    },
    settle: () => {
      finding.settle();
      showFound();
    },
    takeFound: (message) => {
      const isFirst = finding.take(message);
      showFound();
      if (isFirst) {
        goFound(0);
      }
    },
    drop: (request) => {
      finding.drop(request);
      showFound();
    },
  };
}
