import * as vscode from 'vscode';

/** Counts the lines that two lists begin with alike. */
const alike = (one: readonly string[], other: readonly string[]) => {
  const at = one.findIndex((line, index) => line !== other[index]);
  return at < 0 ? one.length : at;
};

/**
 * Finds the one change by which VS Code gives a document another text as a whole, as from the disk. It leaves the lines
 * alone that both begin and end with, by the rules of `ModelService` in VS Code 1.151.1.
 */
export function changeToText(before: string, after: string) {
  const [old, now] = [before, after].map((text) => text.split('\n')) as [
    string[],
    string[],
  ];
  const start = alike(old, now);
  const end = alike(old.slice(start).reverse(), now.slice(start).reverse());
  const [last, lastNow] = [old.length - end, now.length - end];
  if (end > 0) {
    const text = now.slice(start, lastNow).map((line) => `${line}\n`);
    return {
      range: new vscode.Range(start, 0, last, 0),
      text: text.join(''),
    };
  }
  // Without a line below, the change begins at the end of the line above.
  const from = Math.max(start - 1, 0);
  const kept = start > 0 ? old[from]!.length : 0;
  return {
    range: new vscode.Range(from, kept, last - 1, old[last - 1]!.length),
    text: now.slice(from).join('\n').slice(kept),
  };
}
