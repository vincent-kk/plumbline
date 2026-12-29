// filid:contract AC-safe-text-gates
import { describe, expect, it } from 'vitest';
import { HOSTILE_TEXTS } from '#tools/__tests__/helpers/hostileTexts';
import { colorName } from '../lib/gates/colorName';
import { escapeHtml } from '../lib/gates/escapeHtml';
import { nameToken } from '../lib/gates/nameToken';
import { styleAddress } from '../lib/gates/styleAddress';
import { webAddress } from '../lib/gates/webAddress';

const HOSTILE = [
  ...HOSTILE_TEXTS,
  '</p><script>alert(1)</script>',
  '" onload="x" style="y',
  "' onclick='x",
];

describe('what others wrote', () => {
  it('has no sign that ends an element or an attribute', () => {
    for (const text of HOSTILE) {
      expect(escapeHtml(text), text).not.toMatch(/[<>"'`=]/);
    }
    expect(escapeHtml('a & b\n<c>')).toBe('a &#38; b &#60;c&#62;');
  });

  it('is a link only to an address of the web', () => {
    expect(webAddress('https://a.invalid/?b="c"')).toBe(
      'https://a.invalid/?b&#61;&#34;c&#34;',
    );
    for (const address of [
      'javascript:alert(1)',
      'command:plumbline.commit.open',
      'vscode://file/etc/passwd',
      ' https://a.invalid',
      'https:///a',
      '',
    ]) {
      expect(webAddress(address), address).toBeUndefined();
    }
  });

  it('cannot leave a class, a color or an address of a style', () => {
    expect(nameToken('A"><b')).toBe('Ab');
    expect(colorName('git.a.b); }x')).toBe('--vscode-git-a\\.bx');
    expect(styleAddress('https://a/b") c')).toBe('https://a/b%22%29%20c');
  });
});
