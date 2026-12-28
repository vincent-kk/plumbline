// filid:contract AC-commit-details-focus
import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { PAGE_SCRIPT } from '../constants/pageScript';

/** One element that can have the focus, by what tells it from the others. */
interface Place {
  readonly dataset: { readonly act?: string; readonly at?: string };
  readonly href: string | null;
  focus(options?: { readonly preventScroll?: boolean }): void;
}

/**
 * Runs the script of the page over a stand-in for its document. A piece is a list of places there:
 * `act`, `act.at`, or an address.
 */
function openPage() {
  const heard = new Map<string, (event: unknown) => void>();
  let places: Place[] = [];
  let active: unknown;
  /** Whether a focus brought its place into sight. */
  let isScrolled = false;
  const state = { hasFocus: true };
  const body = {
    isFolded: true,
    classList: {
      toggle: (_: string, isFolded: boolean) => (body.isFolded = isFolded),
    },
    ...{ scrollHeight: 90, clientHeight: 30 },
  };
  const more = {
    dataset: { all: 'Show all', less: 'Show less' },
    textContent: '',
    hidden: true,
    setAttribute: () => undefined,
  };
  const main = {
    querySelector: (name: string) => (name === '.body' ? body : more),
    contains: (one: unknown) => places.includes(one as Place) || one === main,
    querySelectorAll: () => places,
    focus: () => (active = main),
    set innerHTML(piece: string) {
      active = undefined;
      places = piece.split(' ').map((name) => {
        const [act = '', at] = name.split('.');
        const isLink = name.startsWith('/');
        const place: Place = {
          dataset: isLink ? {} : { act, ...(at && { at }) },
          href: isLink ? name : null,
          focus: (options) => {
            active = place;
            isScrolled ||= options?.preventScroll !== true;
          },
        };
        return Object.assign(place, {
          className: '',
          getAttribute: () => place.href,
        });
      });
    },
  };
  let kept: unknown;
  vm.runInNewContext(PAGE_SCRIPT, {
    acquireVsCodeApi: () => ({
      getState: () => kept,
      setState: (next: unknown) => (kept = next),
      postMessage: () => undefined,
    }),
    document: {
      querySelector: () => main,
      addEventListener: (name: string, listener: (event: unknown) => void) =>
        heard.set(name, listener),
      hasFocus: () => state.hasFocus,
      get activeElement() {
        return active;
      },
      body: {},
    },
    addEventListener: (name: string, listener: (event: unknown) => void) =>
      heard.set(name, listener),
    ResizeObserver: class {
      observe() {}
    },
    scrollTo: () => undefined,
    scrollY: 0,
  });
  return {
    ...{ body, more, state },
    pressMore: () =>
      heard.get('click')?.({
        target: { closest: (name: string) => (name === '.more' ? more : null) },
      }),
    show: (key: string, html: string) =>
      heard.get('message')?.({ data: { kind: 'show', key, html } }),
    focus: (at: number) => places[at]?.focus({ preventScroll: true }),
    isScrolled: () => isScrolled,
    /** The place that has the focus, or `main`. */
    focused: () => (active === main ? 'main' : places.indexOf(active as Place)),
  };
}

describe('the focus in the page', () => {
  it('stays on the same button when others join before it', () => {
    const page = openPage();
    page.show(
      'k',
      'openCommit copyCommitId openNamedCommit.0 openNamedCommit.1',
    );
    page.focus(1);
    page.show('k', '/pull/12 openCommit copyCommitId');
    expect(page.focused()).toBe(2);
    page.show('k', 'openCommit openNamedCommit.0 openNamedCommit.1');
    expect(page.focused()).toBe('main');
    page.focus(2);
    page.show('k', '/a openNamedCommit.0 openNamedCommit.1');
    expect(page.focused()).toBe(2);
  });

  it('stays on the same one of two links to one address', () => {
    const page = openPage();
    page.show('k', '/pull/12 openCommit /pull/12');
    page.focus(2);
    page.show('k', '/pull/12 openCommit /pull/12');
    expect(page.focused()).toBe(2);
    page.show('k', '/pull/12 openCommit');
    expect(page.focused()).toBe(0);
  });

  it('comes back without a scroll, so that the reader stays at the same line', () => {
    const page = openPage();
    page.show('k', 'openCommit copyCommitId');
    page.focus(1);
    page.show('k', 'openCommit copyCommitId');
    expect(page.focused()).toBe(1);
    expect(page.isScrolled()).toBe(false);
  });

  it('goes to the page for another commit, and is not taken from the editor', () => {
    const page = openPage();
    page.show('k', 'openCommit');
    page.focus(0);
    page.show('other', 'openCommit');
    expect(page.focused()).toBe('main');
    page.focus(0);
    page.state.hasFocus = false;
    page.show('other', 'openCommit');
    expect(page.focused()).toBe(-1);
  });

  it('keeps the opened message for the same commit only', () => {
    const page = openPage();
    const seen = () => [page.body.isFolded, page.more.textContent];
    page.show('k', 'openCommit');
    expect(seen()).toEqual([true, 'Show all']);
    page.pressMore();
    page.show('k', 'openCommit copyCommitId');
    expect(seen()).toEqual([false, 'Show less']);
    page.show('other', 'openCommit');
    expect(seen()).toEqual([true, 'Show all']);
  });
});
