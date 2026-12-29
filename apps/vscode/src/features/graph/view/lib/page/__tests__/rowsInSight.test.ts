// filid:contract AC-graph-view-in-sight
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostMessage } from '#vscode/features/graph/host';
import {
  line,
  piecesOf,
  type Row,
} from '#vscode/features/graph/host/__tests__/helpers/piecesOf';
import { ROW_HEIGHT } from '#vscode/features/graph/view/constants/sizes';
import { createGraphPage, type GraphPage } from '../createGraphPage';
import { FAKE_BROWSER, FakeElement } from './helpers/fakePage';
import { openedMessage } from './helpers/openedMessage';

const ROWS_IN_SIGHT = 10;

/** What the page says, as far as it is looked at here. */
interface Said {
  readonly kind: string;
  readonly first?: number;
  readonly graph?: number;
}

describe('the rows in sight', () => {
  let page: GraphPage;
  let scroller: FakeElement;
  let said: Said[];
  beforeEach(() => {
    Object.entries(FAKE_BROWSER).forEach(([name, value]) =>
      vi.stubGlobal(name, value),
    );
    said = [];
    const root = new FakeElement();
    page = createGraphPage({
      // It is as much of an element as the page needs here.
      page: root as unknown as HTMLElement,
      post: (message) => said.push(message as Said),
    });
    const found = root.querySelector('.rows');
    if (found === null) {
      throw new Error('the page has no list');
    }
    scroller = found;
    scroller.clientHeight = ROWS_IN_SIGHT * ROW_HEIGHT;
    page.take(openedMessage());
  });
  afterEach(() => vi.unstubAllGlobals());

  /** What the host was told of the rows in sight since the last time. */
  const visible = () => said.splice(0).filter(({ kind }) => kind === 'visible');
  const show = (graph: number, rows: readonly Row[]) => {
    piecesOf(rows, rows.length).forEach((piece) =>
      page.take({ kind: 'rows', graph, piece }),
    );
    page.take({ kind: 'place', graph });
    const state: HostMessage = {
      ...{ kind: 'state', graph },
      state: { reading: 'whole', rows: rows.length },
    };
    page.take(state);
  };

  it('are those from the top when the next graph has none of them, and else the first that it has stays', () => {
    show(1, line(1, 200));
    scroller.scrollTo(50 * ROW_HEIGHT + 5);
    show(2, [...line(300, 310), ...line(53, 200)]);
    // The commit 53 was two rows below the first in sight, and is the twelfth now.
    expect(scroller.scrollTop).toBe(9 * ROW_HEIGHT + 5);
    show(3, line(500, 700));
    expect(scroller.scrollTop).toBe(0);
    expect(visible().at(-1)).toMatchObject({ graph: 3, first: 0 });
  });

  it('are told as soon as the first commit comes into sight or leaves it, and not for each row', () => {
    show(1, line(1, 200));
    expect(visible().at(-1)).toMatchObject({ first: 0 });
    // So few rows down no other ones have to be drawn.
    [1, 2, 3].forEach((row) => scroller.scrollTo(row * ROW_HEIGHT));
    expect(visible().map(({ first }) => first)).toEqual([1]);
    [2, 1, 0].forEach((row) => scroller.scrollTo(row * ROW_HEIGHT));
    expect(visible().map(({ first }) => first)).toEqual([0]);
  });
});
