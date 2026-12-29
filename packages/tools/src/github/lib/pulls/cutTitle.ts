import { TITLE_LENGTH_MAX } from '../../constants/api';

/** Cuts a title to the length that GitHub allows, by code points, so that no half of a character is left. */
export const cutTitle = (title: string): string =>
  [...title].slice(0, TITLE_LENGTH_MAX).join('');
