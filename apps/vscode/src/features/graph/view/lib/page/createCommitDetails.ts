import type { HostMessage } from '#vscode/features/graph/host';
import { ROW_HEIGHT } from '../../constants/sizes';
import type { GraphModel } from '../model/createGraphModel';
import { broughtScroll } from '../rows/broughtScroll';
import { detailsHeight } from '../rows/detailsHeight';
import { openedScroll } from '../rows/openedScroll';
import { createDetailsView, type DetailsNeeds } from './createDetailsView';
import { keepFocus } from './keepFocus';
import type { RowList } from './createRowList';

type Told = Extract<
  HostMessage,
  { readonly kind: 'details' | 'files' | 'piece' | 'compared' }
>;

/** The place under a row where its commit is told of. */
export interface CommitDetails {
  readonly isOpen: boolean;
  /** Whether the open commit is not among the rows that are here. */
  readonly isAway: boolean;
  /** The commit that is open. */
  readonly openId: string | undefined;
  /**
   * Tells of the commit of a row, which stays where it is on the screen; nothing closes it, and so does
   * a row without a commit.
   */
  open(row: number | undefined): void;
  /** Opens the commit of a row that was not in sight, and puts the row where that of `HEAD` is put. */
  bring(row: number): void;
  /** Tells what differs between two commits, under the first one. @returns Whether both are here. */
  compare(id: string, other: string): boolean;
  /** Opens a row, or closes it when it is the open one. */
  toggle(row: number): void;
  /** Puts it where its commit is after the rows moved, or closes it when that is gone. */
  settle(): void;
  take(message: Told): void;
  /** Shows the files again after `filesView` says something else. */
  viewChanged(): void;
  /** Closes it when the message that asked for it was refused. */
  drop(request: number): void;
}

/** Creates the place, closed at first. The open commit is kept by its id, since its row changes. */
export function createCommitDetails(
  { root: scroller, setGap, space, topOf, update }: RowList,
  model: Pick<GraphModel, 'titleOf' | 'shown'>,
  needs: DetailsNeeds,
): CommitDetails {
  const { say } = needs;
  /** The message that asked for it, and the number of what was told since. */
  let opened:
    | {
        readonly id: string;
        readonly request: number;
        readonly details?: number;
        /** The two that are compared, the older one first; their rows change before the answer comes. */
        readonly pair?: readonly [string, string];
      }
    | undefined;
  const openedRow = () => opened && model.shown?.rowOf(opened.id);
  let height = 0;
  const settle = () => {
    const row = openedRow();
    if (row === undefined) {
      // It can stand below what is read by now, and comes back with the rows then.
      if (model.shown?.isWhole !== false) {
        opened = undefined;
      }
      keepFocus(
        root,
        () => root.remove(),
        () => scroller.focus(),
      );
      setGap();
      return;
    }
    height = detailsHeight(scroller.offsetWidth);
    setGap({ after: row, height });
    root.style.top = `${topOf(row) + ROW_HEIGHT}px`;
    root.style.height = `${height}px`;
    if (!root.isConnected) {
      space.append(root);
    }
  };
  /** Opens a row with the answer to a message, and holds it where it is. */
  const show = (row: number, request: number) => {
    const { clientHeight, scrollTop } = scroller;
    const before = topOf(row);
    opened = { id: model.shown?.placed.idOf(row) ?? '', request };
    view.clear();
    settle();
    const after = topOf(row);
    scroller.scrollTop = openedScroll({
      ...{ after, before, scrollTop },
      ...{ details: height, height: clientHeight },
    });
    update();
  };
  const open = (row: number | undefined) => {
    const graph = model.shown;
    if (
      graph !== undefined &&
      row !== undefined &&
      row >= graph.placed.offset
    ) {
      const at = { graph: graph.graph, row: graph.hostRow(row) };
      show(row, say({ kind: 'details', ...at }));
    } else if (opened !== undefined) {
      opened = undefined;
      settle();
    }
  };
  const leave = () => open(undefined);
  const view = createDetailsView(
    {
      ...needs,
      openMenu: (items, point, back) =>
        needs.openMenu(items, point, () => {
          back();
          // The commit can have gone away with its details while the menu was open.
          if (document.activeElement === document.body) {
            scroller.focus();
          }
        }),
    },
    leave,
  );
  const { root } = view;
  new ResizeObserver(() => {
    if (root.isConnected && detailsHeight(scroller.offsetWidth) !== height) {
      settle();
    }
  }).observe(scroller);
  root.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape') {
      leave();
    }
  });
  return {
    get openId() {
      return opened?.id;
    },
    get isAway() {
      return opened !== undefined && !root.isConnected;
    },
    get isOpen() {
      return opened !== undefined;
    },
    ...{ open, settle, viewChanged: view.viewChanged },
    bring: (row) => {
      open(row);
      scroller.scrollTop = broughtScroll({
        ...{ top: topOf(row), height: scroller.clientHeight, details: height },
      });
      update();
    },
    toggle: (row) => open(row === openedRow() ? undefined : row),
    compare: (id, otherId) => {
      const graph = model.shown;
      const [row, other] = [graph?.rowOf(id), graph?.rowOf(otherId)];
      if (graph === undefined || row === undefined || other === undefined) {
        return false;
      }
      // A child is always above its parents, so the lower one is the older one.
      const [older, newer] = [Math.max(row, other), Math.min(row, other)];
      const rows = [graph.hostRow(older), graph.hostRow(newer)] as const;
      show(row, say({ kind: 'compare', graph: graph.graph, rows }));
      const { idOf } = graph.placed;
      opened = opened && { ...opened, pair: [idOf(older), idOf(newer)] };
      return true;
    },
    drop: (request) => {
      if (request === opened?.request) {
        open(undefined);
      }
    },
    take: (message) => {
      if (message.kind === 'piece' || message.kind === 'files') {
        if (message.details !== opened?.details) {
          return;
        }
        if (message.kind === 'files') {
          view.setFiles(message);
        } else {
          view.setPiece(message);
        }
      } else if (message.request === opened?.request) {
        opened = { ...opened, details: message.details };
        if (message.kind === 'details') {
          view.show(message);
          return;
        }
        const of = (id: string) => ({ id, subject: model.titleOf(id) ?? '' });
        const [older, newer] = opened.pair ?? ['', ''];
        view.showCompared(message, [of(older), of(newer)]);
      }
    },
  };
}
