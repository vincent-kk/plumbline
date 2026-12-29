// filid:contract AC-github-remote-forms
import { describe, it } from 'vitest';
import { expectRow, type AddressRow } from './helpers/addressRow';

/** Each address with the parts it must give. */
const ROWS: readonly (readonly [string, AddressRow])[] = [
  [
    'https://[::1]:8443/o/r.git',
    ['url', '[::1]', 8443, '', 'o', 'r', 'unsupported-host', false],
  ],
  [
    'HTTPS://GITHUB.COM/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'git+ssh://git@github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://github.com/o/r.git/',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'http://github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    '  https://github.com/o/r.git  ',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://ghp_TOKEN123@github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', true],
  ],
  [
    'ssh://git:pa55@github.com/o/r.git',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', true],
  ],
  [
    'https://u%40x:p@github.com/o/r',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', true],
  ],
  [
    'https://github.com/o/r.git\n',
    ['url', 'github.com', null, '', 'o', 'r', 'supported', false],
  ],
  [
    'https://github.com:443/o/r.git',
    ['url', 'github.com', 443, '', 'o', 'r', 'supported', false],
  ],
  [
    'http://github.com:80/o/r',
    ['url', 'github.com', 80, '', 'o', 'r', 'supported', false],
  ],
  [
    'ssh://[::1]/o/r.git',
    ['url', '[::1]', null, '', 'o', 'r', 'unresolved-alias', false],
  ],
  [
    'https://www.github.com/o/r',
    ['url', 'www.github.com', null, '', 'o', 'r', 'supported', false],
  ],
];

describe('other valid URL forms', () => {
  it.each(ROWS)('%j', expectRow);
});
