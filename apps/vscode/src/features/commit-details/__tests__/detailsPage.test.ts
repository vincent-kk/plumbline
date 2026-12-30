// filid:contract AC-commit-details-page
import { describe, expect, it } from 'vitest';
import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { detailsModel } from '../lib/model/detailsModel';
import { detailsPage } from '../lib/page/detailsPage';
import { pageShell } from '../lib/page/pageShell';
import { PAGE_STYLE } from '../piece/constants/pageStyle';
import type { DetailsFacts } from '../types/detailsFacts';
import { factsOf, fileOf, NOW } from './helpers/facts';

const draw = (more: Partial<DetailsFacts> = {}) =>
  detailsPage(detailsModel(factsOf(more), NOW, 'UTC'));
const trace = {
  ...GRADE_TRACES.confirmed,
  circumstance: 'auth-required' as const,
};

describe('the page of Commit Details', () => {
  it('names every button, and every icon that has no text beside it', () => {
    const drawn = draw({
      trace,
      message: 'T\n\nMore',
      files: { files: [fileOf('added')], total: 1 },
    });
    const buttons = [...drawn.matchAll(/<button ([^>]*)>(.*?)<\/button>/g)];
    expect(buttons.length).toBeGreaterThan(4);
    for (const [, attributes = '', face = ''] of buttons) {
      const text = face.replace(/<[^>]*>|&#x\w+;/g, '').trim();
      expect(text || attributes).toMatch(/^[\w ]+…?$|aria-label="[^"]+"/);
    }
    for (const [icon] of drawn.matchAll(/<span class="codicon[^>]*>/g)) {
      expect(icon).toMatch(/aria-hidden="true"|role="img" aria-label="[^"]+"/);
    }
    expect(drawn).toContain('role="img" aria-label="1 added"');
  });

  it('leaves out what could do nothing', () => {
    const bare = draw();
    expect(bare).toContain('data-act="openCommit"');
    expect(bare).toContain('data-act="showInGraph"');
    for (const act of ['openCommitOnGithub', 'signIn', 'lookUp']) {
      expect(bare).not.toContain(`data-act="${act}"`);
    }
    expect(bare).not.toContain('class="link more"');
    expect(bare).not.toContain('class="pulls"');
    const { picture, ...unpictured } = factsOf();
    expect(picture).toBeDefined();
    expect(detailsPage(detailsModel(unpictured, NOW))).not.toContain('<img');
  });

  it('shows a look-up as an icon whose name says what it is', () => {
    const drawn = draw({ trace: CIRCUMSTANCE_TRACES['looking-up'] });
    expect(drawn).toContain('aria-label="Looking up on GitHub"');
    expect(drawn.replace(/<[^>]*>/g, '')).not.toContain('Looking up');
  });

  it('says what stands in the way of a commit, and nothing while it waits', () => {
    const textOf = (html: string) => html.replace(/<[^>]*>|&#x\w+;/g, '');
    expect(detailsPage({ kind: 'waiting' })).toBe('');
    expect(textOf(detailsPage({ kind: 'empty' }))).toMatch(/^Put the cursor/);
    const note = {
      kind: 'note',
      icon: 'edit',
      text: 'Not committed yet',
    } as const;
    expect(textOf(detailsPage(note))).toBe('Not committed yet');
  });

  it('has the button that asks again in the row of the last pull request, or beside the reason to press it', () => {
    const rowsOf = (more: Partial<DetailsFacts>) =>
      draw(more).match(/<li[ >].*?<\/li>/g) ?? [];
    const isAsking = (row: string) => row.includes('data-act="lookUp"');
    const pulls = [12, 13].map((number) => ({
      ...{ number, url: `https://github.com/o/r/pull/${number}` },
      ...{ title: `Pull ${number}`, state: 'open' as const, at: NOW },
    }));
    const rows = rowsOf({ trace: { ...GRADE_TRACES.unconfirmed, pulls } });
    expect(rows.map(isAsking)).toEqual([false, true]);
    expect(rows.at(-1)).toContain('class="name"');
    const told = rowsOf({ trace: GRADE_TRACES.none });
    expect(told.map(isAsking)).toEqual([true]);
  });

  it('says before the pull requests that the line can be older, where they would hide it in a low view', () => {
    const subject = { ...factsOf().subject, isCloneEnd: true };
    const rows = draw({ trace, subject }).match(/<li[ >].*?<\/li>/g) ?? [];
    expect(rows[0]).toContain('so the line can be older');
    expect(rows[1]).toContain('class="name"');
    expect(rows.slice(1).join('')).not.toContain('can be older');
  });

  it('gives the picture of an author no shape of its own', () => {
    const rules = PAGE_STYLE.match(/^.*\bimg\b.*$/gm);
    expect(rules).toEqual(['.who img { flex: none; }']);
  });

  it('lets only its own style, script and font work, and no image of any server', () => {
    const shell = pageShell({
      nonce: 'n-1',
      cspSource: 'https://csp.invalid',
      fontAddress: 'https://csp.invalid/codicon.ttf',
      ownFontAddress: 'https://csp.invalid/own.ttf',
    });
    const [, policy = ''] =
      /Content-Security-Policy" content="([^"]*)"/.exec(shell) ?? [];
    expect(policy.split('; ')).toEqual([
      "default-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      'img-src data:',
      'font-src https://csp.invalid',
      "style-src 'nonce-n-1'",
      "script-src 'nonce-n-1'",
    ]);
    expect(shell).toContain('--vscode-plumbline-pullRequest\\.openForeground');
    expect(shell.match(/ nonce="n-1"/g)).toHaveLength(2);
    // Without the range the second font would take the characters of the first one.
    const [usual = '', own = ''] = shell.split('@font-face').slice(1);
    expect(usual).toContain('/codicon.ttf")');
    expect(own).toMatch(/\/own\.ttf"\).*unicode-range: /);
  });
});
