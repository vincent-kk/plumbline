// filid:contract AC-graph-actions-names
import { describe, expect, it } from 'vitest';
import { pathText } from '../lib/paths/pathText';

const LETTER = '\ufffd';
const bytes = (...parts: (string | number)[]) =>
  Buffer.concat(
    parts.map((one) =>
      typeof one === 'string' ? Buffer.from(one) : Buffer.from([one]),
    ),
  );

describe('the name of a file as a text', () => {
  it.each([
    'a/b c',
    '\u00e9\u0800\ud7ff\ue000\uffff',
    '\u{10000}\u{10ffff}',
    String.raw`\377`,
    LETTER,
  ])('is the name itself when it is UTF-8, as %j', (name) => {
    expect(pathText(bytes(name))).toBe(name);
    // Also when another one in the same output is none.
    expect(pathText(bytes(name, '\0', 0xff))).toBe(`${name}\0${LETTER}377`);
  });

  it('tells every byte that is none, so that two names stay two', () => {
    const names = [
      ...[bytes('a', 0xff), bytes('a', 0xfe), bytes('a', LETTER, '377')],
      // Cut off, too long for what it says, half of a pair, and beyond the last character.
      ...[bytes(0xe2, 0x82), bytes(0xc0, 0x80), bytes(0xed, 0xa0, 0x80)],
      bytes(0xf4, 0x90, 0x80, 0x80),
    ].map(pathText);
    const told = (...octals: string[]) =>
      octals.map((one) => LETTER + one).join('');
    expect(names).toEqual([
      ...[
        `a${told('377')}`,
        `a${told('376')}`,
        `a${told('357', '277', '275')}377`,
      ],
      ...[told('342', '202'), told('300', '200'), told('355', '240', '200')],
      told('364', '220', '200', '200'),
    ]);
  });
});
