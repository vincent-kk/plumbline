// filid:contract AC-cli-arguments
import { describe, expect, it } from 'vitest';
import { readCommand } from '../lib/arguments/readCommand';

const WISHES = { isJson: false, isOffline: false };
const trace = (more: object) => ({
  kind: 'command',
  command: { name: 'trace', ...WISHES, ...more },
});

describe('the words of a command', () => {
  it.each([
    ['a.ts', { file: 'a.ts' }],
    ['a.ts:7', { file: 'a.ts', lines: { from: 7, to: 7 } }],
    ['a.ts:7-12', { file: 'a.ts', lines: { from: 7, to: 12 } }],
    ['C:/a.ts:7', { file: 'C:/a.ts', lines: { from: 7, to: 7 } }],
    ['C:/a.ts', { file: 'C:/a.ts' }],
    ['a:b', { file: 'a:b' }],
  ])('name a file with its lines: %s', (word, wanted) => {
    expect(readCommand(['trace', word])).toEqual(trace(wanted));
  });

  it('take the options in any place', () => {
    expect(readCommand(['--json', 'trace', 'a', '--offline'])).toEqual(
      trace({ file: 'a', isJson: true, isOffline: true }),
    );
    expect(readCommand(['landed', 'a', 'b', '--into', 'next'])).toEqual({
      kind: 'command',
      command: {
        ...{ name: 'landed', ...WISHES, revisions: ['a', 'b'], into: 'next' },
      },
    });
    expect(readCommand(['landed', 'a'])).toMatchObject({
      command: { into: 'HEAD' },
    });
  });

  it.each([
    [[]],
    [['trace']],
    [['trace', 'a', 'b']],
    [['trace', 'a:0']],
    [['trace', 'a:5-4']],
    [['trace', ':5']],
    [['pulls']],
    [['landed']],
    [['pulls', 'a', '--into', 'b']],
    [['history', 'a']],
    [['trace', 'a', '--unknown']],
  ])('are refused with a reason: %j', (words) => {
    expect(readCommand(words)).toMatchObject({
      ...{ kind: 'misused', fault: expect.stringMatching(/[a-z]/) },
    });
  });

  it('ask for the help or the version, whatever else is there', () => {
    expect(readCommand(['trace', '--help'])).toEqual({ kind: 'help' });
    expect(readCommand(['--version'])).toEqual({ kind: 'version' });
  });
});
