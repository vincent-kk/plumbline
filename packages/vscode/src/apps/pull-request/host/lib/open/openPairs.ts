import * as vscode from 'vscode';
import { pairKey } from './pairKey';
import { pairOf } from './pairOf';

/** Gives the comparisons that are in a tab of any group, by `pairKey`. */
export const openPairs = (): ReadonlySet<string> =>
  new Set(
    vscode.window.tabGroups.all
      .flatMap(({ tabs }) => tabs)
      .flatMap((tab) => {
        const pair = pairOf(tab);
        return pair === undefined ? [] : [pairKey(pair)];
      }),
  );
