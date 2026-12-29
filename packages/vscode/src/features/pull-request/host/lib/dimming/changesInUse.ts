import * as vscode from 'vscode';
import type { Change } from '@plumbline/core/features/pull-request/diff';
import type { Pair } from '../open/pairOf';
import { pairKey } from '../open/pairKey';
import { comparedIn } from './comparedIn';
import { placeIn } from './placeIn';

/** A comparison with its changes in comments alone. */
export interface Compared extends Pair {
  readonly changes: readonly Change[];
}

/**
 * Finds the changes of the comparison that is used which have a cursor on either side.
 * @param compared - By their `pairKey`.
 */
export function changesInUse(
  compared: ReadonlyMap<string, Compared>,
): ReadonlySet<Change> {
  const { activeTextEditor, visibleTextEditors } = vscode.window;
  const keyFor = (editor: vscode.TextEditor) => {
    const pair = comparedIn(editor);
    return pair && pairKey(pair);
  };
  const key = activeTextEditor && keyFor(activeTextEditor);
  const used = key === undefined ? undefined : compared.get(key);
  if (used === undefined) {
    return new Set();
  }
  const sides = visibleTextEditors.filter((editor) => keyFor(editor) === key);
  return new Set(
    used.changes.filter((change) =>
      sides.some(({ document, selections }) => {
        const { start, end } = placeIn(used, document, change);
        return selections.some(
          (one) => one.start.line < end && one.end.line >= start,
        );
      }),
    ),
  );
}
