// filid:contract AC-github-remote-scp-local
import { describe, it } from 'vitest';
import { expectRow, type AddressRow } from './helpers/addressRow';

/** Each address with the parts it must give. */
const ROWS: readonly (readonly [string, AddressRow])[] = [
  [
    'git@github.com:o/r.git',
    ['scp', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'deploy@github.com:o/r.git',
    ['scp', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'git@github.com:2222/r.git',
    ['scp', 'github.com', null, '', '2222', 'r', 'supported', false],
  ],
  [
    'git@gh-work:o/r.git',
    ['scp', 'gh-work', null, '', 'o', 'r', 'unresolved-alias', false],
  ],
  [
    'file:///somewhere/r.git',
    ['local', null, null, '', null, null, 'not-github', false],
  ],
  [
    '/absolute/path/r.git',
    ['local', null, null, '', null, null, 'not-github', false],
  ],
  [
    '../relative/r.git',
    ['local', null, null, '', null, null, 'not-github', false],
  ],
  [
    'https://github.com/o/first.git',
    ['url', 'github.com', null, '', 'o', 'first', 'supported', false],
  ],
  [
    'git@github.com:o/r.git\n',
    ['scp', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'git@github.com:o/pushed.git',
    ['scp', 'github.com', null, '', 'o', 'pushed', 'supported', false],
  ],
  [
    'github.com:o/r',
    ['scp', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  ['C:\\repo', ['local', null, null, '', null, null, 'not-github', false]],
  ['C:/repo/r.git', ['local', null, null, '', null, null, 'not-github', false]],
  [
    '\\\\server\\share\\r.git',
    ['local', null, null, '', null, null, 'not-github', false],
  ],
  [
    'user@host:~/r.git',
    ['scp', 'host', null, '', '~', 'r', 'not-github', false],
  ],
];

describe('scp-like addresses and local paths', () => {
  it.each(ROWS)('%j', expectRow);
});
