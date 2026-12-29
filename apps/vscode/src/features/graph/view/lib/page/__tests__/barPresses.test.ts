// filid:contract AC-graph-view-bar-presses
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { HostMessage } from '#vscode/features/graph/host';
import {
  line,
  piecesOf,
} from '#vscode/features/graph/host/__tests__/helpers/piecesOf';
import { FACT_CASES } from '#vscode/features/graph/view/__tests__/helpers/facts';
import { createGraphPage, type GraphPage } from '../createGraphPage';
import { FAKE_BROWSER, FakeElement } from './helpers/fakePage';
import { openedMessage } from './helpers/openedMessage';

/** What the page says, as far as it is looked at here. */
interface Said {
  readonly kind: string;
  readonly request: number;
  readonly operation?: string;
  readonly input?: unknown;
}

const REFS: Extract<HostMessage, { readonly kind: 'refs' }> = {
  ...{ kind: 'refs', missing: [], remotes: ['o'] },
  refs: {
    ...{ head: FACT_CASES.pull.facts.head, branches: [], remoteBranches: [] },
    ...{ tags: [], stashes: [], unreadable: [] },
  },
};

describe('the buttons of the bar for a remote', () => {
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
    page.take(openedMessage());
    const [piece] = piecesOf(line(1, 3));
    if (piece !== undefined) {
      page.take({ kind: 'rows', graph: 1, piece });
    }
    page.take({ kind: 'place', graph: 1 });
    page.take(REFS);
  });
  afterEach(() => vi.unstubAllGlobals());

  /** @returns What the page said of operations because of it. */
  const press = (label: string) => {
    said = [];
    root
      .all()
      .find((one) => one.getAttribute('aria-label') === label)
      ?.press();
    return said.map(({ kind, operation }) => [kind, operation]);
  };
  /** Answers the last preview. @returns What the page said because of it. */
  const answer = <N extends OperationName>(
    operation: N,
    more: Partial<Operations[N]['facts']> = {},
  ) => {
    const { facts, input } = FACT_CASES[operation];
    const request = said.at(-1)?.request ?? 0;
    const about = { kind: 'preview', request, preview: 1, operation, input };
    said = [];
    page.take({ ...about, facts: { ...facts, ...more } } as HostMessage);
    return said.map(({ kind }) => kind);
  };

  it.each([
    ['Fetch from all remotes', 'fetch', {}],
    ['Pull', 'pull', { ahead: 0 }],
    ['Push', 'push-branch', {}],
  ] as const)(
    'have %s run without a question, and do nothing while it runs',
    (label, operation, facts) => {
      expect(press(label)).toEqual([['preview', operation]]);
      expect(answer(operation, facts)).toEqual(['run']);
      expect(press(label)).toEqual([]);
      // What another button says was not begun yet, so it is not kept quiet.
      const other = label === 'Pull' ? 'Push' : 'Pull';
      expect(press(other)).toHaveLength(1);
      const { input } = FACT_CASES[operation];
      page.take({
        ...{ kind: 'run-ended', operation, input, run: 5, preview: 1 },
        facts: FACT_CASES[operation].facts,
        answer: { kind: 'cancelled', finished: [], text: '', isForced: false },
      } as HostMessage);
      expect(press(label)).toEqual([['preview', operation]]);
    },
  );

  it('push the branch that is checked out', () => {
    press('Push');
    expect(said[0]?.input).toEqual({ ref: 'refs/heads/main' });
  });
});
