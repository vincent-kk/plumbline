import { WORDS_MAX } from '../../constants/limits';

/** Reads what a server says to people from a field of its answer, cut at `WORDS_MAX`; empty when it says nothing. */
export const wordsOf = (value: unknown): string =>
  (typeof value === 'string' ? value : '').trim().slice(0, WORDS_MAX);
