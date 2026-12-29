// filid:contract AC-cli-arguments
import { describe, expect, it } from 'vitest';
import { readCommand } from '../lib/arguments/readCommand';

const WISHES = { isJson: false, isOffline: false };
const trace = (more: object) => ({
  kind: 'command',
  command: { name: 'trace', ...WISHES, ...more },
});

describe('the words of a command', () => {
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
