// filid:contract AC-github-remote-urls
import { describe, it } from 'vitest';
import { expectRow, type AddressRow } from './helpers/addressRow';

/** Each address with the parts it must give. */
const ROWS: readonly (readonly [string, AddressRow])[] = [
  [
    'https://github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://github.com/o/r',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://github.com/o/r/',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://GitHub.com/O/R.git',
    ['url', 'github.com', null, '', 'O', 'R', 'supported', false],
  ],
  [
    'https://user@github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', true],
  ],
  [
    'https://user:secret@github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', true],
  ],
  [
    'https://ghe.corp.example:8443/o/r.git',
    ['url', 'ghe.corp.example', 8443, '', 'o', 'r', 'unsupported-host', false],
  ],
  [
    'https://corp.example/github/o/r.git',
    ['url', 'corp.example', null, 'github', 'o', 'r', 'not-github', false],
  ],
  [
    'ssh://git@github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'ssh://git@github.com:2222/o/r.git',
    ['url', 'github.com', 2222, '', 'o', 'r', 'supported', false],
  ],
  [
    'ssh://git@ssh.github.com:443/o/r.git',
    ['url', 'ssh.github.com', 443, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://github.com/o/r\n',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://github.com/o/r.git\n',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'git://github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://github.com/o/r%20name.git',
    ['url', 'github.com', null, '', 'o', 'r name', 'not-github', false],
  ],
];

describe('addresses git printed, in URL form', () => {
  it.each(ROWS)('%j', expectRow);
});
