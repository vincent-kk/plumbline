// filid:contract AC-page-messages-readers
import { expect, it } from 'vitest';
import { anyOf } from '../lib/anyOf';
import { flag } from '../lib/flag';
import { listOf } from '../lib/listOf';
import { number } from '../lib/number';
import { oneOf } from '../lib/oneOf';
import { optional } from '../lib/optional';
import { shape } from '../lib/shape';
import { text } from '../lib/text';
import { where } from '../lib/where';
import { whole } from '../lib/whole';

const pair = shape<{ from: number; to: number; name?: string }>({
  ...{ from: whole(0, 9), to: whole(0, 9), name: optional(text(3)) },
});

it.each([
  ['a flag', flag, [true, false], [0, 'true', undefined, null]],
  ['a text', text(2), ['', 'ab'], ['abc', 1, ['a']]],
  ['a number', number(0, 1), [0, 0.5, 1], [-1, 1.1, NaN, '1']],
  ['a whole number', whole(1, 3), [1, 3], [0, 4, 1.5, Infinity]],
  ['one of some words', oneOf('a', 'b'), ['a', 'b'], ['c', '', 0]],
  [
    'a list',
    listOf(flag, 2),
    [[], [true, false]],
    [[true, 1], [true, true, true], {}, 'ab'],
  ],
  ['one of some shapes', anyOf<unknown>(flag, text(1)), [true, 'a'], ['ab', 1]],
  [
    'fields that fit',
    where(pair, ({ from, to }) => from <= to),
    [{ from: 1, to: 2 }],
    [{ from: 2, to: 1 }],
  ],
  [
    'an object',
    pair,
    [
      { from: 1, to: 0 },
      { from: 1, to: 0, name: 'ab' },
    ],
    [{ from: 1 }, { from: 1, to: 0, name: 'abcd' }, [], null, 'x'],
  ],
] as const)('%s is read within its limits', (_, read, right, wrong) => {
  right.forEach((value) => expect(read(value)).toEqual({ value }));
  wrong.forEach((value) => expect(read(value)).toBeUndefined());
});

it('takes nothing along that was not asked for', () => {
  const given = JSON.parse(
    '{"from":1,"to":2,"more":3,"__proto__":{"name":"x"}}',
  );
  expect(pair(given)).toEqual({ value: { from: 1, to: 2 } });
  expect(pair(Object.create({ from: 1, to: 2 }))).toBeUndefined();
});
