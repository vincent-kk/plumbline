import type { Uri } from 'vscode';
import type { ChangeSides } from './changeSides';

/** What is brought into sight. */
export interface SeenPlace {
  /** The right side of one of the comparisons. */
  readonly document: Uri;
  /** Counted from 1; its first change without one. */
  readonly line: number | undefined;
}

/**
 * What `_workbench.openMultiDiffEditor` takes to open comparisons, or to bring one of them into sight in the tab that has them.
 * @param source - Names the tab: a request with the source of an open tab goes to that tab.
 * @param seen - Missing to open them from the first one on.
 */
export function changesRequest(
  title: string,
  source: Uri,
  sides: readonly ChangeSides[],
  seen?: SeenPlace,
): object {
  const resources = sides.map(({ left, right }) => ({
    ...{ originalUri: left, modifiedUri: right },
  }));
  const request = { title, multiDiffSourceUri: source, resources };
  if (seen === undefined) {
    return request;
  }
  const { document, line } = seen;
  const range = line !== undefined && {
    ...{ startLineNumber: line, startColumn: 1 },
    ...{ endLineNumber: line, endColumn: 1 },
  };
  const reveal = { modifiedUri: document, ...(range && { range }) };
  return { ...request, reveal };
}
