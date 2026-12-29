import * as vscode from 'vscode';
import { pairKey } from '../open/pairKey';
import { pairOf, type Pair } from '../open/pairOf';

const pairsInSight = (): readonly Pair[] =>
  vscode.window.tabGroups.all.flatMap(
    ({ activeTab }) => pairOf(activeTab) ?? [],
  );

/**
 * Tells which comparison an editor is a side of.
 * @returns `undefined` for an editor of its own, which has a column, and when comparisons in sight that differ have
 *   its document: nothing tells then which of them it is.
 */
export function comparedIn({
  document,
  viewColumn,
}: vscode.TextEditor): Pair | undefined {
  const uri = String(document.uri);
  const [pair, ...others] = pairsInSight().filter(
    ({ left, right }) => left === uri || right === uri,
  );
  const isOne = others.every((one) => pair && pairKey(one) === pairKey(pair));
  return viewColumn === undefined && isOne ? pair : undefined;
}
