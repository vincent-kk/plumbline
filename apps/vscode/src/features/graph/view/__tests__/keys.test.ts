// filid:contract AC-graph-view-keys
import { describe, expect, it } from 'vitest';
import { keyAction, type KeyPlace } from '../lib/model/keyAction';

const PLACE: KeyPlace = {
  row: 4,
  count: 100,
  page: 10,
  headRow: 7,
  own: [2, 4, 5],
};
const press = (
  key: string,
  { alt = false, shift = false, command = false } = {},
  place: Partial<KeyPlace> = {},
) =>
  keyAction(
    { key, altKey: alt, shiftKey: shift, isCommand: command },
    { ...PLACE, ...place },
  );
const NOWHERE: KeyPlace = { count: 100, page: 10, headRow: 7, own: [2] };

describe('a key on the graph', () => {
  it.each([
    ['ArrowDown', 5],
    ['ArrowUp', 3],
    ['PageDown', 14],
    ['PageUp', 0],
    ['Home', 0],
    ['End', 99],
  ])('%s goes to row %i', (key, row) => {
    expect(press(key)).toEqual({ kind: 'go', row });
  });

  it('begins at the commit of HEAD, or at the first row without one', () => {
    const at = (place: KeyPlace) =>
      keyAction(
        { key: 'ArrowDown', altKey: false, shiftKey: false, isCommand: false },
        place,
      );
    expect(at(NOWHERE)).toEqual({ kind: 'go', row: 7 });
    const { count, own, page } = NOWHERE;
    expect(at({ count, own, page })).toEqual({ kind: 'go', row: 0 });
    expect(at({ ...NOWHERE, count: 0 })).toBeUndefined();
  });

  it('picks further along the branch with Shift, and goes on elsewhere', () => {
    expect(press('ArrowUp', { shift: true })).toEqual({
      kind: 'extend',
      row: 2,
    });
    expect(press('ArrowDown', { shift: true }, { row: 5 })).toBeUndefined();
    expect(press('ArrowDown', { shift: true }, { row: 9 })).toEqual({
      kind: 'go',
      row: 10,
    });
  });

  it('moves a commit with Alt, and nothing that cannot be moved', () => {
    expect(press('ArrowUp', { alt: true })).toEqual({ kind: 'move', by: -1 });
    expect(press('ArrowDown', { alt: true })).toEqual({ kind: 'move', by: 1 });
    expect(press('ArrowDown', { alt: true }, { row: 9 })).toBeUndefined();
  });

  it('opens the menu by either key, and the commit', () => {
    expect(press('F10', { shift: true })).toEqual({ kind: 'menu' });
    expect(press('ContextMenu')).toEqual({ kind: 'menu' });
    expect(press('F10')).toBeUndefined();
    expect(press('Enter')).toEqual({ kind: 'open' });
    expect(press('Escape')).toEqual({ kind: 'close' });
    const none = keyAction(
      { key: 'Enter', altKey: false, shiftKey: false, isCommand: false },
      NOWHERE,
    );
    expect(none).toBeUndefined();
  });

  it('goes on along the branch with Command, and takes one more with Space', () => {
    const go = (key: string, row: number) =>
      press(key, { command: true }, { row });
    expect(go('ArrowDown', 4)).toEqual({ kind: 'reach', row: 5 });
    expect(go('ArrowUp', 4)).toEqual({ kind: 'reach', row: 2 });
    expect([go('ArrowDown', 5), go('ArrowDown', 9)]).toEqual([
      undefined,
      undefined,
    ]);
    expect(press(' ')).toEqual({ kind: 'toggle' });
  });

  it('goes to the search, and leaves every other command to VS Code', () => {
    expect(press('f', { command: true })).toEqual({ kind: 'find' });
    expect(press('Enter', { command: true })).toBeUndefined();
    expect(press('f')).toBeUndefined();
  });
});
