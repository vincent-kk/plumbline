// filid:contract AC-graph-view-refresh-button
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostMessage } from '#vscode/features/graph/host';
import { createGraphPage, type GraphPage } from '../createGraphPage';
import { FAKE_BROWSER, FakeElement } from './helpers/fakePage';
import { openedMessage } from './helpers/openedMessage';

const state = (reading: 'reading' | 'whole' | 'failed'): HostMessage => ({
  ...{ kind: 'state', graph: 1, state: { reading, rows: 0 } },
});

describe('the button Refresh of the page', () => {
  let page: GraphPage;
  let root: FakeElement;
  let said: { readonly kind: string; readonly request: number }[];
  beforeEach(() => {
    vi.useFakeTimers();
    Object.entries(FAKE_BROWSER).forEach(([name, value]) =>
      vi.stubGlobal(name, value),
    );
    said = [];
    root = new FakeElement();
    page = createGraphPage({
      // It is as much of an element as the page needs here.
      page: root as unknown as HTMLElement,
      post: (message) => said.push(message as (typeof said)[number]),
    });
    page.take(openedMessage());
    page.take(state('whole'));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const button = () =>
    root.all().find((one) => one.getAttribute('aria-label') === 'Refresh');
  const look = () => button()?.querySelector('.codicon')?.className;
  /** Presses it, and gives the number of what the host is asked. */
  const press = () => {
    said = [];
    button()?.press();
    const asked = said.filter(({ kind }) => kind === 'refresh');
    expect(asked).toHaveLength(1);
    return asked[0]?.request ?? 0;
  };

  it('asks for all, turns until that was read, and then has a check', () => {
    expect(look()).toBe('codicon codicon-refresh');
    const request = press();
    expect(look()).toBe('codicon codicon-refresh turns');
    page.take({ kind: 'done', request });
    page.take(state('reading'));
    vi.advanceTimersByTime(5000);
    expect(look()).toBe('codicon codicon-refresh turns');
    page.take(state('whole'));
    vi.advanceTimersByTime(0);
    expect(look()).toBe('codicon codicon-check');
    vi.advanceTimersByTime(1500);
    expect(look()).toBe('codicon codicon-refresh');
  });

  it('stands still again when the host refused it, or opened the repository anew', () => {
    for (const answer of [
      (request: number): HostMessage => ({
        ...{ kind: 'refused', request, reason: 'not-shown' },
      }),
      () => openedMessage(),
    ]) {
      const request = press();
      page.take(answer(request));
      vi.advanceTimersByTime(1500);
      expect(look()).toBe('codicon codicon-refresh');
    }
  });

  it('stands still while the graph is read by itself', () => {
    page.take(state('reading'));
    page.take(state('whole'));
    vi.advanceTimersByTime(5000);
    expect(look()).toBe('codicon codicon-refresh');
  });
});
