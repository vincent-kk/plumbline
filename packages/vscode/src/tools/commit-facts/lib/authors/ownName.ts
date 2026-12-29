import { COMMIT_TEXT } from '../../constants/commitText';

/**
 * Marks a name as the user's own, such as `Ann (You)`.
 * @param name - As git or GitHub has it. A word stands for one that is empty.
 */
export const ownName = (name: string): string =>
  name.trim() === '' ? COMMIT_TEXT.you : `${name}${COMMIT_TEXT.youMark}`;
