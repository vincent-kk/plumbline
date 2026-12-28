import { readMergeTitle } from './readMergeTitle';
import { readTitleNumber } from './readTitleNumber';

/**
 * Reads the pull request number that GitHub writes into the title of the commit a merge makes,
 * a merge commit or a squash.
 * @returns The number, or `undefined` for a title of another form.
 */
export const readPullNumber = (title: string): number | undefined =>
  readMergeTitle(title)?.number ?? readTitleNumber(title);
