import type { Confirmation } from '#vscode/features/graph/view/types/confirmation';
import type { Namesake } from '#vscode/features/graph/view/types/asked';

/**
 * Makes the two ways to a remote branch whose name a local one has that does not follow it.
 * @param now - The one that is asked about.
 */
export const namesakeWays = (
  namesake: Namesake,
  now: 'switch-branch' | 'track-branch',
): NonNullable<Confirmation['ways']> => [
  {
    label: 'Use the branch you have',
    isNow: now === 'switch-branch',
    to: {
      operation: 'switch-branch',
      input: { ref: namesake.ref, namesake },
    },
  },
  {
    label: 'Create a branch with another name',
    isNow: now === 'track-branch',
    to: {
      operation: 'track-branch',
      input: { ref: namesake.of, name: '', namesake },
    },
  },
];
