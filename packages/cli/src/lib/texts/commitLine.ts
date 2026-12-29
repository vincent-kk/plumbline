import { cleanText } from '@plumbline/core/tools/safe-text';
import type { ToldCommit } from '../../types/answers';

/** As many digits as name one commit in a very large repository. */
const SHOWN_DIGITS = 12;
/** The day of a date in the form of ISO 8601. */
const DAY_LETTERS = 10;

/** Tells a commit in one line, without the letters that others could steer a terminal with. */
export const commitLine = ({ author, date, id, title }: ToldCommit): string =>
  [
    id.slice(0, SHOWN_DIGITS),
    date.slice(0, DAY_LETTERS),
    cleanText(author),
    cleanText(title),
  ].join('  ');
