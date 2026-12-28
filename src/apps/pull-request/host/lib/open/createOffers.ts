import * as vscode from 'vscode';
import { pairKey } from './pairKey';
import { openPairs } from './openPairs';
import { pairOf, type Pair } from './pairOf';

/** What is known of comparisons, by their two documents. */
export interface Offers<T> extends vscode.Disposable {
  /**
   * Remembers it for a comparison, whether a tab with it is in front, comes there later or is about to be opened. What
   * was remembered for a comparison that is in no tab any more is forgotten.
   */
  offer(pair: Pair, value: T): void;
  /**
   * Remembers it again if it was forgotten, and forgets nothing itself. Call it once the tab is there: until then a comparison
   * that is offered quickly after this one has it forgotten.
   */
  restore(pair: Pair, value: T): void;
  /** Gives the comparison in front, with what is known of it, while that is offered. */
  inFront(): { readonly pair: Pair; readonly value: T } | undefined;
  /** Whether something is known of a comparison, offered or not. */
  has(pair: Pair): boolean;
  /** Tells VS Code again, when `isOffered` can say something else than before. */
  update(): void;
}

/**
 * Creates it with nothing known, and tells VS Code from then on whether something is known of the comparison in front.
 * @param contextKey - The condition by which the manifest shows a button.
 * @param isOffered - Whether what is known of a comparison is offered now; always without it.
 */
export function createOffers<T>(
  contextKey: string,
  isOffered: (pair: Pair, value: T) => boolean = () => true,
): Offers<T> {
  const known = new Map<string, T>();
  /** What VS Code was told last. The window can know more, from an extension host before this one. */
  let told: boolean | undefined;
  const { tabGroups } = vscode.window;
  const inFront = () => {
    const pair = pairOf(tabGroups.activeTabGroup.activeTab);
    const value = pair && known.get(pairKey(pair));
    return pair && value !== undefined && isOffered(pair, value)
      ? { pair, value }
      : undefined;
  };
  const update = () => {
    const isKnown = inFront() !== undefined;
    if (isKnown !== told) {
      told = isKnown;
      void vscode.commands.executeCommand('setContext', contextKey, isKnown);
    }
  };
  const forgetClosed = () => {
    const open = openPairs();
    const closed = [...known.keys()].filter((key) => !open.has(key));
    closed.forEach((key) => known.delete(key));
  };
  const listening = vscode.Disposable.from(
    tabGroups.onDidChangeTabs(update),
    tabGroups.onDidChangeTabGroups(update),
  );
  update();
  return {
    offer: (pair, value) => {
      forgetClosed();
      known.set(pairKey(pair), value);
      update();
    },
    restore: (pair, value) => {
      if (!known.has(pairKey(pair))) {
        known.set(pairKey(pair), value);
        update();
      }
    },
    inFront,
    has: (pair) => known.has(pairKey(pair)),
    update,
    dispose: () => listening.dispose(),
  };
}
