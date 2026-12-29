// filid:contract AC-blame-view-hover-lines
import { describe, expect, it } from 'vitest';
import {
  growthOf,
  TOO_FAST,
} from '@plumbline/core/src/__tests__/helpers/growthOf';
import { readLinks } from '#vscode/tools/commit-facts/lib/message/readLinks';
import { cutColumns } from '@plumbline/core/src/tools/safe-text/lib/columns/cutColumns';
import { cutText } from '../lib/hover/text/cutText';
import { linkText } from '../lib/hover/text/linkText';
import { splitParts } from '../lib/hover/text/splitParts';
import { textWidth } from '../lib/hover/text/textWidth';
import { wrapText } from '../lib/hover/text/wrapText';
import { decoded, REPOSITORY } from './helpers/hoverValues';

const PLACES = { repositoryUrl: REPOSITORY, commits: new Map() };
const OPEN = { command: 'open', uri: 'file:///a' };
const link = (text: string, span = { start: 0, end: text.length }) =>
  linkText(splitParts(readLinks(text, PLACES), [span])[0] ?? [], OPEN);
/** The lines of a text. */
const wrap = (text: string, width: number) =>
  wrapText(text, width).map(({ start, end }) => text.slice(start, end));

describe('the lines of a text in the hover', () => {
  it('keep the whole address of a link that is only partly shown', () => {
    const text = 'See https://a.invalid/issues/12 now';
    const address = 'https://a.invalid/issues/12';
    for (const [start, end, face] of [
      [0, 18, 'https://a.inva'],
      [18, 35, 'lid/issues/12'],
    ] as const) {
      expect(decoded(link(text, { start, end }))).toContain(
        `[${face}](${address} "${address}")`,
      );
    }
    expect(link(text, { start: 0, end: 4 })).toBe('See ');
  });

  it('have each part on its lines once, and a very long address as a text', () => {
    const text = `a #1 https://a.invalid/${'x'.repeat(90)} b #2#3 ${'y'.repeat(30)}`;
    const parts = readLinks(text, PLACES);
    for (const width of [3, 7, 40]) {
      const spans = wrapText(text, width);
      const lines = splitParts(parts, spans);
      expect(
        lines.map((line) => line.map((part) => part.text).join('')),
      ).toEqual(wrap(text, width));
    }
    const long = `https://a.invalid/${'x'.repeat(1000)}`;
    expect(readLinks(long, PLACES)).toEqual([{ text: long }]);
  });

  it.each(['-', '.', 'a.', 'a/', 'a/b-', '$(', '# ', 'http://'])(
    'are read in a time that grows with their length only: %s',
    (text) => {
      const reading = (length: number) => {
        const long = text.repeat(length / text.length);
        return () => [link(long), wrap(long, 40)];
      };
      expect(growthOf(reading, 15_000)).toBeLessThan(TOO_FAST);
    },
  );

  it('count a wide letter double, and break between words', () => {
    expect(textWidth('가나')).toBeGreaterThan(1.7 * textWidth('ab'));
    expect(wrap('one two three', textWidth('one two.'))).toEqual([
      'one two',
      'three',
    ]);
    // A word that is wider than a line goes on in the next one, as in languages without spaces.
    const long = `a ${'字'.repeat(12)} b`;
    expect(wrap(long, 5)).toEqual(['a', '字字字字字', '字字字字字', '字字 b']);
    expect(wrap('ab', 0.1)).toEqual(['a', 'b']);
  });

  it('are cut between words, or in one that is long', () => {
    expect(cutText('one two', 40)).toBe('one two');
    expect(cutText('one two three', textWidth('one two th…'))).toBe('one two…');
    expect(cutText('o averyveryverylongword', textWidth('o averyvery…'))).toBe(
      'o averyvery…',
    );
  });

  it('cut code by its columns', () => {
    expect(cutColumns('abcdef', 6)).toBe('abcdef');
    expect(cutColumns('abcdefg', 6)).toBe('abcde…');
    expect(cutColumns('가나다라', 6)).toBe('가나…');
  });
});
