import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** What git says of a file whose lines it can tell apart, there and in the index. */
const TEXT = /^i\/(?:lf|crlf|mixed) +w\/(?:lf|crlf|mixed) /;
/** At the top first, since git reads every file that it is asked about. */
const PLACES = [':(top,glob)*', ':(top)'];

/**
 * Finds a file that an editor shows as text. VS Code would hold a window with a question over any other one.
 * @param repository - A folder with a worktree of git, which is only read.
 * @returns The path of the smallest one that git follows, of those at the top when there are any.
 */
export function textFileIn(repository) {
  for (const place of PLACES) {
    const { status, stdout } = spawnSync(
      'git',
      ['--no-optional-locks', 'ls-files', '--eol', '-z', '--', place],
      { cwd: repository, encoding: 'utf8', maxBuffer: 1 << 28 },
    );
    if (status !== 0) {
      throw new Error('--graph-source is no repository of git');
    }
    const files = stdout
      .split('\0')
      .filter((line) => TEXT.test(line))
      .map((line) => path.join(repository, line.slice(line.indexOf('\t') + 1)))
      .toSorted(
        (one, other) => fs.statSync(one).size - fs.statSync(other).size,
      );
    if (files[0] !== undefined) {
      return files[0];
    }
  }
  throw new Error('--graph-source has no text file that git follows');
}
