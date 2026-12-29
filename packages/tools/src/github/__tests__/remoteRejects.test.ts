// filid:contract AC-github-remote-rejects
import { describe, it } from 'vitest';
import { expectRow, type AddressRow } from './helpers/addressRow';

/** Each address with the parts it must give. */
const ROWS: readonly (readonly [string, AddressRow])[] = [
  [
    'https://github.com/o/r/tree/main',
    ['url', 'github.com', null, 'o/r', 'tree', 'main', 'not-github', false],
  ],
  [
    'https://github.com//r.git',
    ['url', 'github.com', null, '', null, null, 'not-github', false],
  ],
  [
    'git@github.com:22:o/r.git',
    ['scp', 'github.com', null, '', '22:o', 'r', 'not-github', false],
  ],
  [
    'https://github.com/o%2Fr.git',
    ['url', 'github.com', null, '', null, null, 'not-github', false],
  ],
  [
    'https://github.com/o/r.git?x=1#frag',
    ['invalid', null, null, '', null, null, 'not-github', true],
  ],
  [
    'https://ghe.example/enterprise/o/r.git',
    ['url', 'ghe.example', null, 'enterprise', 'o', 'r', 'not-github', false],
  ],
  [
    'https://x:tok@en@github.com/o/r.git',
    ['invalid', null, null, '', null, null, 'not-github', true],
  ],
  [
    'git:pa55@github.com:o/r.git',
    ['invalid', null, null, '', null, null, 'not-github', true],
  ],
  [
    'https://github.com/o/r.git?access_token=SECRET',
    ['invalid', null, null, '', null, null, 'not-github', true],
  ],
  [
    'https://github.com/o/r#tok:SECRET@x',
    ['invalid', null, null, '', null, null, 'not-github', true],
  ],
  [
    'host:/abs/o/r.git',
    ['scp', 'host', null, 'abs', 'o', 'r', 'not-github', false],
  ],
  [
    'https://github.com/o/r.wiki.git',
    ['url', 'github.com', null, '', 'o', 'r.wiki', 'not-github', false],
  ],
  [
    'https://github.com/o/.git',
    ['url', 'github.com', null, '', null, null, 'not-github', false],
  ],
  [
    'https://github.com/o/r.git extra',
    ['invalid', null, null, '', null, null, 'not-github', false],
  ],
  [
    'https://github.com/o/r.wiki',
    ['url', 'github.com', null, '', 'o', 'r.wiki', 'not-github', false],
  ],
];

describe('refused and foreign addresses', () => {
  it.each(ROWS)('%j', expectRow);
});
