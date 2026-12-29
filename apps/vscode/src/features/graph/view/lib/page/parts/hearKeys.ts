import { ROW_HEIGHT } from '#vscode/features/graph/view/constants/sizes';
import type { LoadedGraph } from '../../model/createLoadedGraph';
import type { Picks } from '../../model/createPicks';
import { keyAction, type KeyAction } from '../../model/keyAction';
import type { PickWay } from '../../model/pickRows';
import type { CommitDetails } from '../createCommitDetails';
import type { RowList } from '../createRowList';

/** What the keys are about, and what they do. */
export interface KeyNeeds {
  readonly shown: () => LoadedGraph | undefined;
  readonly picks: Pick<Picks, 'picked' | 'pick'>;
  readonly details: Pick<CommitDetails, 'isOpen' | 'open' | 'toggle'>;
  /** Picks a row in one of the ways, or says why not. */
  readonly onPick: (row: number, way: PickWay) => void;
  /** Picks a row alone and brings it on the screen. */
  readonly onGo: (row: number) => void;
  /** Moves the commits that a press on the row is about, 1 for down. */
  readonly onMove: (row: number, by: 1 | -1) => void;
  readonly onMenu: (row: number) => void;
  readonly onFind: () => void;
}

/** Hears the keys of the page. The search is reached from everywhere, the rest is about the rows. */
export function hearKeys(
  page: HTMLElement,
  { reveal, root: scroller }: Pick<RowList, 'root' | 'reveal'>,
  needs: KeyNeeds,
): void {
  const { details, onPick, picks, shown } = needs;
  const pickUpTo = (way: PickWay) => (row: number) => {
    onPick(row, way);
    reveal(row);
  };
  const doKey: {
    readonly [K in KeyAction['kind']]: (row: number, by: 1 | -1) => void;
  } = {
    go: (row) => {
      if (details.isOpen && row >= (shown()?.placed.offset ?? 0)) {
        picks.pick(row);
        details.open(row);
      } else {
        details.open(undefined);
        needs.onGo(row);
      }
    },
    extend: pickUpTo('up-to'),
    reach: pickUpTo('reach'),
    toggle: (row) => onPick(row, 'toggle'),
    move: needs.onMove,
    menu: needs.onMenu,
    open: details.toggle,
    close: (row) => {
      if ((picks.picked?.rows.length ?? 0) > 1) {
        picks.pick(row);
      } else {
        details.open(undefined);
      }
    },
    find: needs.onFind,
  };
  page.addEventListener('keydown', (event) => {
    const { own = [], placed } = shown() ?? {};
    const { count = 0, headRow } = placed ?? {};
    const { altKey, ctrlKey, key, metaKey, shiftKey } = event;
    const row = picks.picked?.row;
    const action = keyAction(
      { altKey, key, shiftKey, isCommand: ctrlKey || metaKey },
      {
        ...{ count, own },
        page: Math.max(1, Math.floor(scroller.clientHeight / ROW_HEIGHT) - 1),
        ...(row !== undefined && { row }),
        ...(headRow !== undefined && { headRow }),
      },
    );
    if (action?.kind === 'find' || (action && event.target === scroller)) {
      event.preventDefault();
      const at = 'row' in action ? action.row : (row ?? 0);
      doKey[action.kind](at, 'by' in action ? action.by : 1);
    }
  });
}
