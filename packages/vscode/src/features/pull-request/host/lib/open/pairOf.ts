import * as vscode from 'vscode';

/** The addresses of the two documents of a comparison. */
export interface Pair {
  readonly left: string;
  readonly right: string;
}

/** Tells what a tab compares; `undefined` for a tab of something else. */
export function pairOf(tab: vscode.Tab | undefined): Pair | undefined {
  const input = tab?.input;
  return input instanceof vscode.TabInputTextDiff
    ? { left: String(input.original), right: String(input.modified) }
    : undefined;
}
