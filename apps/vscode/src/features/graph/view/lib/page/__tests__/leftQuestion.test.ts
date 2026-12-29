// filid:contract AC-graph-view-left-question
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostMessage, Note } from '#vscode/features/graph/host';
import {
  idOf,
  line,
  piecesOf,
} from '#vscode/features/graph/host/__tests__/helpers/piecesOf';
import { FACT_CASES } from '#vscode/features/graph/view/__tests__/helpers/facts';
import { ROW_HEIGHT } from '#vscode/features/graph/view/constants/sizes';
import { createGraphPage, type GraphPage } from '../createGraphPage';
import { FAKE_BROWSER, FakeElement } from './helpers/fakePage';
import { openedMessage } from './helpers/openedMessage';

/** What the page says, as far as it is looked at here. */
interface Said extends Partial<Note> {
  readonly kind: string;
  readonly request: number;
  readonly token: string;
}

describe('a question that is open when the graph shows another repository', () => {
  let page: GraphPage;
  let root: FakeElement;
  let said: Said[];
  beforeEach(() => {
    Object.entries(FAKE_BROWSER).forEach(([name, value]) =>
      vi.stubGlobal(name, value),
    );
    said = [];
    root = new FakeElement();
    page = createGraphPage({
      // It is as much of an element as the page needs here.
      page: root as unknown as HTMLElement,
      post: (message) => said.push(message as Said),
    });
    const scroller = root.querySelector('.rows');
    if (scroller === null) {
      throw new Error('the page has no list');
    }
    scroller.clientHeight = 10 * ROW_HEIGHT;
    page.take(openedMessage());
    const [piece] = piecesOf(line(1, 3));
    if (piece === undefined) {
      throw new Error('there are no rows');
    }
    page.take({ kind: 'rows', graph: 1, piece });
    page.take({ kind: 'place', graph: 1 });
    // A press twice on the name of a remote branch asks for the name of the one that is made here.
    page.take({
      ...{ kind: 'refs', missing: [], remotes: ['o'] },
      refs: {
        head: FACT_CASES.pull.facts.head,
        remoteBranches: [
          {
            ...{ remote: 'o', name: 'topic', ref: 'refs/remotes/o/topic' },
            ...{ commit: idOf(1), committedAt: 0 },
          },
        ],
        ...{ branches: [], tags: [], stashes: [], unreadable: [] },
      },
    } as HostMessage);
    const label = scroller.querySelector('.ref');
    if (label === null) {
      throw new Error('no row names the branch');
    }
    scroller.pressTwice(label);
    said = [];
  });
  afterEach(() => vi.unstubAllGlobals());

  const isOpen = () => root.querySelector('dialog') !== null;
  const field = () => root.querySelector('dialog')?.querySelector('input');
  const write = (text: string) => {
    const input = field();
    if (!input) {
      throw new Error('there is no field');
    }
    input.value = text;
  };
  const openOther = () => {
    page.take({ ...openedMessage(), token: 'other' } as HostMessage);
    return said.filter(({ kind }) => kind === 'notify');
  };

  it('is told of with what was written in it, which can be copied', () => {
    expect(field()?.value).toBe('topic');
    write('my-topic');
    // What has an older token is not heard by the host.
    expect(openOther()).toMatchObject([
      {
        ...{ tone: 'attention', token: 'other' },
        buttons: [
          { label: 'Copy Text', act: { kind: 'copy', text: 'my-topic' } },
        ],
      },
    ]);
    expect(isOpen()).toBe(false);
    expect(openOther()).toHaveLength(1);
  });

  it('goes without a word when nothing was written in it', () => {
    expect(openOther()).toEqual([]);
    expect(isOpen()).toBe(false);
  });

  it('is told of when the name in it was refused and stands there again', () => {
    write('taken');
    const agree = root
      .querySelector('dialog')
      ?.all()
      .find((one) => one.classList.contains('ready'));
    agree?.press();
    const asked = said.find(({ kind }) => kind === 'preview');
    page.take({
      ...{ kind: 'preview', operation: 'track-branch' },
      ...{ request: asked?.request, input: {} },
      refusal: { reason: 'name-taken' },
    } as HostMessage);
    expect(field()?.value).toBe('taken');
    expect(openOther()).toMatchObject([
      { buttons: [{ act: { kind: 'copy', text: 'taken' } }] },
    ]);
  });
});
