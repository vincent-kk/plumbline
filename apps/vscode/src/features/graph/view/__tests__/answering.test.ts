// filid:contract AC-graph-view-answering
import { expect, it } from 'vitest';
import { afterPress } from '../lib/operations/afterPress';
import { canAgree } from '../lib/operations/canAgree';
import type { Option, TextField } from '../types/confirmation';

const LIMITS = { nameMax: 5, messageMax: 20 };
const option = (more: Partial<Option<string>> = {}): Option<string> => ({
  ...{ label: '', choice: '' },
  ...more,
});
const field = (more: Partial<TextField<string>> = {}): TextField<string> => ({
  ...{ label: 'Name', value: '', most: 'nameMax', write: (text) => text },
  ...more,
});
const isReady = (
  options: readonly Option<string>[],
  ...chosen: readonly boolean[]
) => canAgree({ options }, chosen, undefined, LIMITS).isReady;

it('needs what is needed, itself or another one of its group', () => {
  expect(isReady([])).toBe(true);
  expect(isReady([option()], false)).toBe(true);
  expect(isReady([option({ isNeeded: true })], false)).toBe(false);
  expect(isReady([option({ isNeeded: true })], true)).toBe(true);
  const ways = ['way', 'way', 'other'].map((group) =>
    option({ group, isNeeded: group === 'way' }),
  );
  expect(isReady(ways, false, false, true)).toBe(false);
  expect(isReady(ways, false, true, false)).toBe(true);
  // Two without a group are not of one.
  const alone = [option({ isNeeded: true }), option({ isNeeded: true })];
  expect(isReady(alone, true, false)).toBe(false);
});

it('needs a text that may not be missing, and one that fits', () => {
  const ready = (text: string, more: Partial<TextField<string>> = {}) =>
    canAgree({ options: [], field: field(more) }, [], text, LIMITS);
  expect(ready('main')).toEqual({ isReady: true });
  expect(ready(' ')).toEqual({ isReady: false });
  expect(ready(' ', { isOptional: true })).toEqual({ isReady: true });
  // The host counts what is written, with the spaces around it.
  expect(ready('main  ')).toEqual({
    ...{ isReady: false, tooLong: { length: 6, most: 5 } },
  });
  expect(ready('main  ', { most: 'messageMax' })).toEqual({ isReady: true });
});

it('takes back the others of a group, whichever way a box is pressed', () => {
  const options = [
    ...[option({ group: 'way' }), option({ group: 'way' })],
    ...[option({ group: 'other' }), option()],
  ];
  expect(afterPress(options, [true, true, true, true], 1)).toEqual([
    ...[false, true, true, true],
  ]);
  expect(afterPress(options, [true, false, true, true], 1)).toEqual([
    ...[false, false, true, true],
  ]);
  expect(afterPress(options, [true, false, true, true], 3)).toEqual([
    ...[true, false, true, true],
  ]);
});
