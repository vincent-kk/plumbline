import type { OpenState } from '../../types/review';
import { pullName } from './pullName';

/** Names a pull request together with its last commit, to which the lines of a comparison and its comments belong. */
export const headName = (
  state: Pick<OpenState, 'number' | 'place'>,
  head: string,
): string => `${pullName(state)} ${head}`;
