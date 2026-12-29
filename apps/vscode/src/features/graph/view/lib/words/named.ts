import { cleanName } from '@plumbline/core/tools/safe-text';
import { inQuotes } from './inQuotes';

/** Writes the name of a branch, a tag or a remote in a sentence, or its whole name without the folder. */
export const named = (name: string): string =>
  inQuotes(cleanName(name.replace(/^refs\/(?:heads|remotes|tags)\//, '')));
