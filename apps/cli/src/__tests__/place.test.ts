// filid:contract AC-cli-place
import { describe, expect, it } from 'vitest';
import { readCommand } from '../lib/arguments/readCommand';

describe('the file of a command', () => {
  it.each([
    ['a.ts', { file: 'a.ts' }],
    ['a.ts:7', { file: 'a.ts', lines: { from: 7, to: 7 } }],
    ['a.ts:7-12', { file: 'a.ts', lines: { from: 7, to: 12 } }],
    ['C:/a.ts:7', { file: 'C:/a.ts', lines: { from: 7, to: 7 } }],
    ['C:/a.ts', { file: 'C:/a.ts' }],
    ['a:b', { file: 'a:b' }],
  ])('is named with its lines: %s', (word, wanted) => {
    expect(readCommand(['trace', word])).toEqual({
      kind: 'command',
      command: { name: 'trace', isJson: false, isOffline: false, ...wanted },
    });
  });

  it.each(['a:0', 'a:5-4', ':5'])(
    'is refused with lines that cannot be: %s',
    (word) => {
      expect(readCommand(['trace', word])).toEqual({
        kind: 'misused',
        fault: `${word} does not name lines from 1 on, the first one first.`,
      });
    },
  );
});
