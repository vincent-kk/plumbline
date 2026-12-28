import { BAR_WORDS } from '../../constants/barWords';

/** Where the graph is among what was found. */
export interface FoundPlace {
  readonly state: 'reading' | 'done' | 'bad-pattern' | 'too-slow';
  readonly count: number;
  /** From 0; missing when nothing was found. */
  readonly at?: number;
}

/** Says how much was found; nothing while the search goes on. */
export function foundText(found: FoundPlace | undefined): string {
  if (found === undefined || found.state === 'reading') {
    return '';
  }
  if (found.state !== 'done') {
    return {
      'bad-pattern': BAR_WORDS.badPattern,
      'too-slow': BAR_WORDS.tooSlow,
    }[found.state];
  }
  return found.at === undefined
    ? BAR_WORDS.noResults
    : `${found.at + 1} of ${found.count}`;
}
