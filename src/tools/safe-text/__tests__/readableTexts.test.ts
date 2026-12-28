// filid:contract AC-safe-text-texts
import { describe, expect, it } from 'vitest';
import { cutBeforeNumber } from '../lib/columns/cutBeforeNumber';
import { cleanName } from '../lib/texts/cleanName';
import { cleanText } from '../lib/texts/cleanText';
import { messageText } from '../lib/texts/messageText';
import { shownText } from '../lib/texts/shownText';

const [TURN, NONE, WIDE, BELL, MARK, BOX] = [
  ...[0x202e, 0x200b, 0xa0, 0x7, 0xfffd, 0x2423],
].map((one) => String.fromCodePoint(one));

describe('a text of somebody else', () => {
  it('has a mark for what turns or controls it, and keeps its lines', () => {
    expect(shownText(`a${TURN}b${BELL}c\n\td`)).toBe(`a${MARK}b${MARK}c\n\td`);
    expect(cleanText(`a${TURN}b${BELL}c\n\td`)).toBe('abc d');
  });

  it('shows every space and every character without a width of a name', () => {
    expect(cleanName(`old branch.${WIDE}Its${NONE}x`)).toBe(
      `old${BOX}branch.${BOX}Its${MARK}x`,
    );
  });

  it('shows what ends a line or looks like nothing in a name', () => {
    const blanks = [0x2028, 0x2029, 0x2800, 0x3000].map((one) =>
      String.fromCodePoint(one),
    );
    expect(cleanName(blanks.join('a'))).toBe(Array(4).fill(BOX).join('a'));
  });

  it('keeps other scripts and pictures', () => {
    const name = `기능/${String.fromCodePoint(0x1f600)}-é`;
    expect([shownText(name), cleanName(name), cleanText(name)]).toEqual([
      ...[name, name, name],
    ]);
  });

  it.each([
    ['is not cut when it fits', 'Carry a roof (#18)', 18, 'Carry a roof (#18)'],
    ['keeps its number', 'Carry a roof (#18)', 17, 'Carry a ro… (#18)'],
    ['has wide letters', '지붕을 얹는다 (#18)', 14, '지붕을 … (#18)'],
    ['has its number elsewhere', 'Mend (#18) again', 10, 'Mend (#18…'],
    ['has two', 'Revert "Mend (#1)" (#18)', 16, 'Revert "M… (#18)'],
    ['has no digits there', 'Carry a roof (#a)', 12, 'Carry a roo…'],
    ['has no room beside it', 'Mend (#1234567)', 11, 'Mend (#123…'],
  ])('%s when it is cut before a number', (_, text, columns, cut) => {
    expect(cutBeforeNumber(text, columns)).toBe(cut);
  });

  it('has no link in a message of VS Code', () => {
    expect(messageText('See [a](command:quit) and [b] (c)')).toBe(
      'See [a] (command:quit) and [b] (c)',
    );
    expect(messageText(`[a]${TURN}(command:quit)`)).toBe('[a] (command:quit)');
  });
});
