import { hasAbility } from './abilities';

/** What Windows refuses in the name of a file, and so in that of a branch or a tag, for which git keeps a file. */
const REFUSED = /["*:<>?|\n\t]/g;

/**
 * Gives a name with letters that a test wants to see come through, or the nearest one that the system allows. No file on that
 * system can have the wanted one, so nothing goes unseen, and all else that the test looks at is still looked at.
 */
export const oddName = (name: string): string =>
  hasAbility('anyName') ? name : name.replace(REFUSED, '+');
