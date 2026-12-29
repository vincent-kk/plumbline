// filid:contract AC-blame-view-hover-message
import { describe, expect, it } from 'vitest';
import { authorFigure } from '#vscode/tools/author-pictures/lib/draw/authorFigure';
import { commitCard } from '../lib/hover/commitCard';
import type { HoverCommit, HoverFrame } from '../types/hoverCard';
import { commitOf, decoded, frameOf, seen } from './helpers/hoverValues';

const card = (
  more: Partial<HoverCommit> = {},
  frame: Partial<HoverFrame> = {},
) => commitCard(commitOf(more), frameOf(frame));
const read = (...asked: Parameters<typeof card>) =>
  seen(card(...asked))
    .split('\n')
    .map((row) => row.trim());
const infoOf = (summary: string) => ({ ...commitOf().info, summary });

const TOOLS =
  '(git-commit) b2b2b2b (copy) (git-branch) | (git-compare) (history) | (github)';
const LONG = Array.from({ length: 30 }, (_, at) => `word${at}`).join(' ');

describe('the title and the message of the hover', () => {
  it('shows four lines of a title, and all of it with the message when it is open', () => {
    const info = infoOf(`${LONG} ${LONG} ${LONG}`);
    const closed = read({ info, body: 'Below' });
    expect(closed[4]).toMatch(/… Show all$/);
    expect(closed[5]).toBe(TOOLS);
    expect(closed.join()).not.toContain('Below');
    const view = { isExpanded: true, hasAllPulls: false };
    const open = read({ info, body: 'Below' }, { view });
    const tools = open.indexOf(TOOLS);
    expect(open.slice(tools - 2, tools)).toEqual(['Below', 'Show less']);
    expect(open.join(' ')).not.toContain('…');
    expect(read({ info }, { view })[tools - 2]).toBe('Show less');
  });

  it('shows two lines of a message, and the button that opens the rest', () => {
    const closed = card({ body: LONG });
    const rows = read({ body: LONG }).slice(2, 5);
    expect(rows[1]).toMatch(/word\d+… Show all$/);
    expect(rows[2]).toBe(TOOLS);
    const asked = {
      uri: 'file:///repo/a.txt',
      line: 4,
      commit: commitOf().target.commit,
      isExpanded: true,
      hasAllPulls: false,
    };
    expect(closed).toContain(
      `[Show all](command:view?${encodeURIComponent(JSON.stringify([asked]))} "Show all")`,
    );
  });

  it('shows every line of an open message, and the button that closes it', () => {
    const open = read(
      { body: `${LONG}\n\nThe end` },
      { view: { isExpanded: true, hasAllPulls: false } },
    );
    expect(open).toContain('The end');
    expect(open).toContain('Show less');
    expect(open.join(' ')).toContain('word29');
  });

  it('keeps the paragraphs of an open message apart, and not those of a closed one', () => {
    const body = 'One\nTwo\n \n\nThree\nFour';
    const view = { isExpanded: true, hasAllPulls: false };
    expect(card({ body }, { view })).toContain(
      '\n\nOne<br>Two\n\nThree<br>Four<br>',
    );
    expect(card({ body: 'One\n\nTwo' })).toContain('One<br>Two\n\n');
  });

  it('has no button where nothing is cut, and one where only lines follow', () => {
    expect(card({ body: 'One\n\n\nTwo' })).not.toContain('Show all');
    expect(read({ body: 'One\nTwo\nThree' })[3]).toBe('Two… Show all');
    expect(read()[2]).toBe(TOOLS);
  });

  it('links the whole address in a line that is cut', () => {
    const address = 'https://a.invalid/issues/12';
    const cut = decoded(card({ body: `One\nSee ${address}\nThree` }));
    expect(cut).toContain(`](${address} "${address}")… [Show all]`);
    const long = `${address}/${'x'.repeat(200)}`;
    const linksIn = (isExpanded: boolean) =>
      decoded(
        card(
          { body: `See ${long}` },
          { view: { isExpanded, hasAllPulls: false } },
        ),
      ).split(`](${long} "${long}")`).length - 1;
    expect(linksIn(false)).toBe(1);
    expect(linksIn(true)).toBeGreaterThan(2);
  });

  it('counts the lines of a language without spaces', () => {
    const rows = read({ body: '壁の傾きを下から測る。'.repeat(30) });
    expect(rows[3]).toMatch(/… Show all$/);
    expect(rows[4]).toBe(TOOLS);
  });

  it('says so when an open message is longer than what is read of it', () => {
    const view = { isExpanded: true, hasAllPulls: false };
    const lines = (body: string) => read({ body }, { view }).join('\n');
    expect(lines('word '.repeat(3000))).toMatch(/…\nShow less/);
    expect(lines('word '.repeat(300))).not.toContain('…');
  });

  it('has the figure for a picture with which it is too long, and gives up no link', () => {
    const view = { isExpanded: true, hasAllPulls: false };
    const body = '#1 '.repeat(100);
    const picture = authorFigure();
    const usual = card({ body, picture }, { view });
    expect(usual).toContain('/issues/1');
    const pictureOf = (length: number) =>
      `data:image/png;base64,${'A'.repeat(length)}`;
    const large = { body, picture: pictureOf(100_000 - usual.length + 500) };
    expect(card(large, { view })).toBe(usual);
    const small = { body, picture: pictureOf(100) };
    expect(card(small, { view })).toContain(pictureOf(100));
  });

  it('stays shorter than what VS Code reads, with the tools', () => {
    const view = { isExpanded: true, hasAllPulls: false };
    for (const body of ['#1 ', '*', `https://a.invalid/${'x'.repeat(900)} `]) {
      const shown = card(
        {
          info: infoOf('*'.repeat(9999)),
          body: body.repeat(10_000 / body.length),
          change: { added: 'x' },
        },
        { view },
      );
      expect(shown.length, body).toBeLessThanOrEqual(100_000);
      expect(seen(shown)).toContain(TOOLS);
      expect(shown).toMatch(/```$/);
    }
    // Every link of the tools carries the address of the file.
    const uri = `file:///${'字'.repeat(900)}`;
    const target = { ...commitOf().target, uri };
    const body = '{'.repeat(10_000);
    const shown = card({ target, body }, { view });
    expect(shown.length).toBeLessThanOrEqual(100_000);
    expect(seen(shown)).toMatch(/\{…\nShow less/);
    expect(seen(shown)).toContain(TOOLS);
  });
});
