import type { GraphHead } from '@plumbline/core/features/graph/data';
import type { FoundAgain } from '#vscode/features/graph/view/types/outcome';
import type { NameOf } from '#vscode/features/graph/view/types/nameOf';

/**
 * Gives the commit where `HEAD` was on no branch, since maybe nothing else leads there once it has left.
 * @param goesTo - Where it is now; the same commit is not told.
 */
export const leftHead = (
  head: GraphHead,
  goesTo: string | undefined,
  nameOf: NameOf,
): readonly FoundAgain[] =>
  head.kind === 'detached' && head.commit !== goesTo
    ? [{ id: head.commit, line: `HEAD was at ${nameOf(head.commit)}` }]
    : [];
