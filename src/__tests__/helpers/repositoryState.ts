import * as fs from 'node:fs';
import * as path from 'node:path';
import type { TestRepository } from './testRepository';

/**
 * Reads all that a user could lose: every reference, `HEAD`, the index, the stash, and the bytes
 * of every file in the worktree, those git does not track among them.
 */
export function repositoryState(repository: TestRepository) {
  const lines = (...args: string[]) =>
    repository.text(args, { allowFail: true }).split('\n');
  const files = fs
    .readdirSync(repository.root, { recursive: true, encoding: 'utf8' })
    .filter((name) => name !== '.git' && !name.startsWith(`.git${path.sep}`))
    .filter((name) => fs.statSync(path.join(repository.root, name)).isFile());
  return {
    head: repository.text(['symbolic-ref', '-q', 'HEAD'], { allowFail: true }),
    commit: repository.text(['rev-parse', '-q', '--verify', 'HEAD'], {
      allowFail: true,
    }),
    refs: lines('for-each-ref', '--format=%(refname) %(objectname)'),
    index: lines('ls-files', '-s'),
    stash: lines('stash', 'list', '--format=%H %gs'),
    files: Object.fromEntries(
      files.map((name) => [
        name,
        fs.readFileSync(path.join(repository.root, name), 'latin1'),
      ]),
    ),
  };
}
