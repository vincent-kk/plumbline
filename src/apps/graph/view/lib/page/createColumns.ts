import type { GraphColumns } from '@apps/graph/host';
import { GRAPH_WORDS } from '../../constants/presentation';
import {
  FIRST_LANES,
  LANE_EDGE,
  LEAST_GRAPH_WIDTH,
  LEAST_TEXT_WIDTH,
  LEAST_TITLE_WIDTH,
} from '../../constants/sizes';
import { laneX } from '../rows/laneX';
import { element } from '@tools/page-kit/elements';
import { addGrip } from './parts/addGrip';

/** The widths that are kept for the user. That of the graph follows its lanes, and the titles take what is left. */
export type ColumnWidths = Pick<
  GraphColumns,
  'dateWidth' | 'authorWidth' | 'pullWidth'
>;

/** What the names of the columns tell. */
export interface ColumnsNeeds {
  /** Hears the width of the graph, in pixels, whenever it changes. */
  readonly onGraph: (width: number) => void;
  /** Hears the widths that the user chose, once an edge is let go. */
  readonly onWidths: (widths: ColumnWidths) => void;
}

/** The names above the rows, with the edges that set the widths of the columns. */
export interface Columns {
  readonly root: HTMLElement;
  /** The name above the titles, which is as wide as they are. */
  readonly title: HTMLElement;
  /** Makes room for so many lanes, unless the user chose a width. */
  fitLanes(lanes: number): void;
  /** Keeps the graph within half of the list. */
  fitList(width: number): void;
  /** Gives the columns the widths that were chosen, and the others their first ones. */
  showWidths(widths: ColumnWidths): void;
}

const setWidth = (name: string, width?: number) =>
  document.documentElement.style.setProperty(
    name,
    width === undefined ? null : `${width}px`,
  );

/** Creates the names of the columns. The widths are set on the page, since every row has them too. */
export function createColumns({ onGraph, onWidths }: ColumnsNeeds): Columns {
  const words = GRAPH_WORDS.columns;
  const graph = element('span', {}, words.graph);
  const title = element('span', {}, words.description);
  const date = element('span', { class: 'date' }, words.date);
  const author = element('span', { class: 'author' }, words.author);
  const pull = element('span', { class: 'pr' }, words.pull);
  const root = element(
    'div',
    { class: 'head line' },
    ...[graph, title, date, author],
    element('span', { class: 'id' }, words.commit),
    pull,
  );

  let lanes = 1;
  let chosen: number | undefined;
  let most = Infinity;
  const apply = () => {
    const last = Math.max(1, Math.min(lanes, FIRST_LANES)) - 1;
    const wanted = chosen ?? laneX(last) + LANE_EDGE;
    const width = Math.round(
      Math.max(LEAST_GRAPH_WIDTH, Math.min(most, wanted)),
    );
    setWidth('--graph', width);
    onGraph(width);
  };
  const choose = (width?: number) => {
    chosen = width;
    apply();
  };
  addGrip(graph, {
    ...{ label: GRAPH_WORDS.graphWidth, side: 'end' },
    limits: () => ({ least: LEAST_GRAPH_WIDTH, most }),
    onWidth: choose,
    onEnd: () => undefined,
    onReset: () => choose(),
  });

  let widths: ColumnWidths = {};
  const showWidths = ({ authorWidth, dateWidth, pullWidth }: ColumnWidths) => {
    widths = {
      ...(dateWidth !== undefined && { dateWidth }),
      ...(authorWidth !== undefined && { authorWidth }),
      ...(pullWidth !== undefined && { pullWidth }),
    };
    setWidth('--date', dateWidth);
    setWidth('--author', authorWidth);
    setWidth('--pull', pullWidth);
  };
  /** Lets a column take room of the titles, down to the least that these need. */
  const addEdge = (cell: HTMLElement, name: keyof ColumnWidths) => {
    const spare = () => Math.max(0, title.offsetWidth - LEAST_TITLE_WIDTH);
    addGrip(cell, {
      ...{ label: GRAPH_WORDS[name], side: 'start' },
      limits: () => ({
        least: LEAST_TEXT_WIDTH,
        most: cell.offsetWidth + spare(),
      }),
      onWidth: (width) => showWidths({ ...widths, [name]: width }),
      onEnd: () => onWidths(widths),
      onReset: () => {
        showWidths({ ...widths, [name]: undefined });
        onWidths(widths);
      },
    });
  };
  addEdge(date, 'dateWidth');
  addEdge(author, 'authorWidth');
  addEdge(pull, 'pullWidth');
  return {
    ...{ root, title, showWidths },
    fitLanes: (count) => {
      lanes = count;
      apply();
    },
    fitList: (width) => {
      most = width / 2;
      apply();
    },
  };
}
