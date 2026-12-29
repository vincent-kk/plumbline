import { shownText } from '@plumbline/tools/safe-text';

const FENCE = '```';
/** What can stand around a whole answer: the first and the last character of each kind. */
const QUOTES = ['""', "''", '``', '“”', '‘’', '「」'];

const withoutFence = (text: string) => {
  const lines = text.split('\n');
  const isFenced =
    lines.length > 2 && text.startsWith(FENCE) && lines.at(-1) === FENCE;
  return isFenced ? lines.slice(1, -1).join('\n').trim() : text;
};

const withoutQuotes = (text: string) => {
  const inside = text.slice(1, -1);
  const isQuoted = QUOTES.some(
    ([first = '', last = '']) =>
      text.length > 2 &&
      text.startsWith(first) &&
      text.endsWith(last) &&
      // Else the marks belong to two places in the text.
      !inside.includes(last),
  );
  return isQuoted ? inside.trim() : text;
};

/** Makes the message of an answer: without what stands around it, and with a mark for each character that nobody sees. */
export const cleanAnswer = (answer: string): string =>
  shownText(withoutQuotes(withoutFence(answer.replace(/\r\n?/g, '\n').trim())));
