import type { Search } from '../../types/pageMessage';

const SPECIAL = /[\\^$.*+?()[\]{}|/-]/g;

/**
 * Makes the pattern of a search. The beginning and the end of a line are those of a title or a name.
 * @returns Nothing for a pattern of the user that is none.
 */
export function patternOf({
  isCaseSensitive,
  isPattern,
  text,
}: Search): RegExp | undefined {
  const source = isPattern ? text : text.replace(SPECIAL, String.raw`\$&`);
  try {
    return new RegExp(source, isCaseSensitive ? 'gm' : 'gim');
  } catch {
    return undefined;
  }
}
