// filid:contract AC-blame-view-hover-text
import { describe, expect, it } from 'vitest';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { readLinks } from '#vscode/tools/commit-facts/lib/message/readLinks';
import { commandLink } from '../lib/hover/markup/commandLink';
import { codeLine } from '../lib/hover/markup/gates/codeLine';
import { encodeAddress } from '../lib/hover/markup/gates/encodeAddress';
import { escapeText } from '../lib/hover/markup/gates/escapeText';
import { nameToken } from '../lib/hover/markup/gates/nameToken';
import { linkText } from '../lib/hover/text/linkText';
import { messageBody } from '#vscode/tools/commit-facts/lib/message/messageBody';
import { namedCommitIds } from '#vscode/tools/commit-facts/lib/message/namedCommitIds';
import { HOSTILE_TEXTS } from '@plumbline/core/src/__tests__/helpers/hostileTexts';
import { COMMIT, decoded, REPOSITORY } from './helpers/hoverValues';

const SHORT = COMMIT.slice(0, 7);
const PLACES = {
  repositoryUrl: REPOSITORY,
  commits: new Map([[SHORT, COMMIT]]),
};
const OPEN = { command: 'open', uri: 'file:///a' };
const link = (text: string) => linkText(readLinks(text, PLACES), OPEN);

describe('the texts of the hover', () => {
  it('are one line without what cannot be seen', () => {
    const [turned, none] = [0x202e, 0].map((code) =>
      String.fromCodePoint(code),
    );
    expect(cleanText(` a\n\tb ${turned}c${none}d `)).toBe('a b cd');
  });

  it('link an address, a number with or without a repository, and a commit that is here', () => {
    const links = (text: string) =>
      readLinks(text, PLACES)
        .filter(({ url, commit }) => url ?? commit)
        .map(({ text: part, url, commit }) => [part, url ?? commit]);
    expect(
      links(
        `Fix #12 and o/other#3 (see https://a.invalid/x_(y)?z=1.) of ${SHORT}`,
      ),
    ).toEqual([
      ['#12', `${REPOSITORY}/issues/12`],
      ['o/other#3', 'https://github.com/o/other/issues/3'],
      ['https://a.invalid/x_(y)?z=1', 'https://a.invalid/x_(y)?z=1'],
      [SHORT, COMMIT],
    ]);
    expect(links('deadbee a#1 ##2 javascript:x command:y file:///z')).toEqual(
      [],
    );
  });

  it('keep a number as text while the repository is not known', () => {
    expect(readLinks('Fix #12', { commits: new Map() })).toEqual([
      { text: 'Fix ' },
      { text: '#12' },
    ]);
  });

  it('have no sign that means something, but read as they were written', () => {
    const signs = Array.from({ length: 95 }, (_, at) =>
      String.fromCharCode(32 + at),
    ).join('');
    for (const text of [signs, ...HOSTILE_TEXTS]) {
      const escaped = escapeText(text);
      expect(escaped.replace(/&#\d+;/g, ''), text).toMatch(/^[A-Za-z0-9 ]*$/);
      expect(decoded(escaped)).toBe(text);
    }
    expect(escapeText('a\nb')).toBe('a b');
    const breaks = String.fromCodePoint(0x2028, 0x2029);
    expect(codeLine(`\ta\n\r${breaks}\`\`\``)).toBe('  a```');
    expect(nameToken('git-merge" x')).toBe('git-mergex');
  });

  it('stay inert beside their links', () => {
    for (const text of HOSTILE_TEXTS) {
      const written = link(text);
      const rest = written.replace(
        /\[(?:&#\d+;|[\w ])*\]\([\w:/.%?=&;-]* "(?:&#\d+;|\w)*"\)/g,
        '',
      );
      expect(rest.replace(/&#\d+;/g, ''), text).toMatch(/^[A-Za-z0-9 ]*$/);
    }
    // A browser takes the backslash for a slash, so the server would be the second one.
    expect(decoded(link('https://good.invalid\\@evil.invalid/x'))).toContain(
      '(https://good.invalid "https://good.invalid")\\@evil',
    );
  });

  it('keep an address in its link', () => {
    expect(encodeAddress('https://a.invalid/(b)/"c"?d=1&e=%20#f')).toBe(
      'https://a.invalid/%28b%29/%22c%22?d=1&e=%20#f',
    );
    expect(decoded(link('At https://[::1]/x, https://[::1].'))).toBe(
      'At [https://[::1]/x](https://[::1]/x "https://[::1]/x"), [https://[::1]](https://[::1] "https://[::1]").',
    );
    expect(encodeAddress('https://[a](b)/[c]')).toBe(
      'https://%5Ba%5D%28b%29/%5Bc%5D',
    );
    expect(encodeAddress("a'b*c!d$(e)<f>\\g 한")).toBe(
      'a%27b%2Ac%21d%24%28e%29%3Cf%3E%5Cg%20%ED%95%9C',
    );
  });

  it('open the commit a message names', () => {
    const args = encodeURIComponent(
      JSON.stringify([{ uri: OPEN.uri, commit: COMMIT }]),
    );
    expect(link(`Reverts ${SHORT}.`)).toBe(
      `Reverts [${SHORT}](command:open?${args} "Open Commit")&#46;`,
    );
  });

  it('cannot leave a tooltip or the argument of a command', () => {
    const face = escapeText('x');
    expect(commandLink(face, 'open', { uri: "a(b)'c" }, 'Say "x"')).toBe(
      '[x](command:open?%5B%7B%22uri%22%3A%22a%28b%29%27c%22%7D%5D "Say &#34;x&#34;")',
    );
    expect(commandLink(face, 'open', undefined, 'X')).toBe(
      '[x](command:open "X")',
    );
  });

  it('leave the title of the message out', () => {
    expect(messageBody('Title\n\nOne\n\nTwo\n')).toBe('One\n\nTwo');
    expect(messageBody('\nTitle\nstill it\r\n\r\nOne')).toBe('One');
    expect(messageBody('Title\n')).toBe('');
  });

  it('name each commit once, up to a number of them', () => {
    const long = 'a'.repeat(40);
    const text = `${SHORT} ${long} ${SHORT} abc123 ABCDEF1 1234567x ${'c'.repeat(65)} fedcba9`;
    expect(namedCommitIds(text, 9)).toEqual([SHORT, long, 'fedcba9']);
    expect(namedCommitIds(text, 1)).toEqual([SHORT]);
  });
});
