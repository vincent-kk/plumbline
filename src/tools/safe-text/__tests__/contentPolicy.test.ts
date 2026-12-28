// filid:contract AC-safe-text-policy
import type { Webview } from 'vscode';
import { describe, expect, it } from 'vitest';
import { piece } from '../lib/gates/piece';
import { contentPolicy } from '../lib/policy/contentPolicy';
import { writePage } from '../lib/write/writePage';

const PLACES = { nonce: 'n-1', cspSource: 'https://a.invalid' };

describe('the content policy', () => {
  it('names all that may be loaded, and an image only when it is embedded', () => {
    expect(contentPolicy(PLACES).split('; ')).toEqual([
      "default-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      'img-src data:',
      'font-src https://a.invalid',
      "style-src 'nonce-n-1'",
      "script-src 'nonce-n-1'",
    ]);
  });

  it('cannot be left by what it is given', () => {
    const nonce = `x'; script-src *; "`;
    const drawn = contentPolicy({ nonce, cspSource: '"><b>' });
    expect(drawn).not.toMatch(/["<>]/);
    expect(drawn).toMatch(/; script-src 'nonce-xscript-src'$/);
  });
});

describe('a page', () => {
  it('is written as it was given', () => {
    const webview = { html: 'old' } as Webview;
    writePage(webview, piece`<p>${1}</p>`);
    expect(webview.html).toBe('<p>1</p>');
  });
});
