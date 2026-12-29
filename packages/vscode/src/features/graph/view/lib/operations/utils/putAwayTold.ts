import type { FoundAgain } from '#vscode/features/graph/view/types/outcome';
import type { NameOf } from '#vscode/features/graph/view/types/nameOf';

/** Names the changes that git had put away for a merge. It forgets them before it brings them back. */
export const putAwayTold = (
  putAway: string | undefined,
  nameOf: NameOf,
): readonly FoundAgain[] =>
  putAway === undefined
    ? []
    : [
        {
          id: putAway,
          line: `git had put your changes away as ${nameOf(putAway)}`,
        },
      ];
