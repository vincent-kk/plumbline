// filid:contract AC-graph-actions-command
import { describe, expect, it } from 'vitest';
import { removeCommand } from '../lib/command/removeCommand';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { typedCommand } from '../lib/command/typedCommand';

const NAMES = [
  ...['x', 'a b', '한글', `a'b"c`, '$(touch x)', '`touch x`', '-d', '!!', '~'],
  ...['a;b', 'a&b', '*', '\\', '#x', '', 'a\\', '%PATH%', "''", 'a\nb'],
];

describe('a command for a terminal', () => {
  it('gives a shell exactly its words', () => {
    const repository = TestRepository.create();
    // git prints its words back, and is started by a shell of its own for an alias.
    const { posix } = typedCommand(['printf', '%s\\0', ...NAMES]);
    const said = repository.run(['-c', `alias.say=!${posix};:`, 'say']);
    repository.dispose();
    expect(said.stdout.toString()).toBe(`${NAMES.join('\0')}\0`);
  });

  it('leaves alone what needs no quotes', () => {
    const argv = ['git', 'push', 'origin', ':refs/heads/fix/a-1_b.c'];
    const line = argv.join(' ');
    expect(typedCommand(argv)).toEqual({ argv, posix: line, powershell: line });
  });

  it('quotes a word that zsh takes for the place of a program', () => {
    const { posix } = typedCommand(['git', '=ls', 'a=ls']);
    expect(posix).toBe("git '=ls' a=ls");
  });

  it.each([
    ["it's", "git 'it''s'"],
    ['$x', "git '$x'"],
    // It takes a round quote for a straight one, and what follows for a command.
    ['x’;y;’', "git 'x’’;y;’’'"],
    [
      '\u{2018}\u{201a}\u{201b}',
      "git '\u{2018}\u{2018}\u{201a}\u{201a}\u{201b}\u{201b}'",
    ],
    // These would be two words, a variable, and an option with a word behind it.
    ['a,b', "git 'a,b'"],
    ['@x', "git '@x'"],
    ['-x.y', "git '-x.y'"],
    ['--no-edit', 'git --no-edit'],
    ['a"b', undefined],
    ['a\\', undefined],
    ['', undefined],
  ])('is written for PowerShell when %j gets through it', (word, line) => {
    expect(typedCommand(['git', word]).powershell).toBe(line);
  });

  it('removes files whose folder has a round quote in its name', () => {
    expect(removeCommand(['/it’s/a.lock', '/b.lock']).powershell).toBe(
      "Remove-Item -LiteralPath '/it’’s/a.lock','/b.lock'",
    );
  });
});
