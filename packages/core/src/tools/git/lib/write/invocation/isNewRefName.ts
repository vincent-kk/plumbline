import { isRefName } from './isRefName';

/** Tells whether git makes a branch or a tag of a name: also not `HEAD`, and none like an option. */
export const isNewRefName = (name: string): boolean =>
  isRefName(name) && !name.startsWith('-') && name !== 'HEAD';
