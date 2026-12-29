// filid:contract AC-cli-arguments
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readCommand } from '../lib/arguments/readCommand';

const ROOT = path.resolve(__dirname, '../..');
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

  it.each([
    [['trace', 'a', '--unknown'], "Unknown option '--unknown'."],
    [['landed', 'a', '--into'], "Option '--into <value>' argument missing."],
    [
      ['landed', 'a', '--into', '--json'],
      "Option '--into' argument is ambiguous.",
    ],
  ])('are refused in one whole sentence: %j', (words, fault) => {
    expect(readCommand(words)).toEqual({ kind: 'misused', fault });
  });

  it.each(['README.md', 'skills/plumbline-cli/SKILL.md'])(
    'are understood as %s writes them',
    (document) => {
      const text = fs.readFileSync(path.join(ROOT, document), 'utf8');
      const written = [
        ...text.matchAll(/^plumbline-cli [^#\n]+|`plumbline-cli [^`]+/gm),
      ];
      const kinds = written.map(([line]) =>
        readCommand(line.trim().split(/\s+/).slice(1)),
      );
      for (const name of ['trace', 'pulls', 'landed']) {
        expect(kinds).toContainEqual({
          kind: 'command',
          command: expect.objectContaining({ name }),
        });
      }
      expect(kinds.filter(({ kind }) => kind === 'misused')).toEqual([]);
    },
  );

  it('ask for the help or the version, whatever else is there', () => {
    expect(readCommand(['trace', '--help'])).toEqual({ kind: 'help' });
    expect(readCommand(['--version'])).toEqual({ kind: 'version' });
  });
});
