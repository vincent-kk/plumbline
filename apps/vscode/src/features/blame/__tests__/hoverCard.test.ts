// filid:contract AC-blame-view-hover-card
import { describe, expect, it } from 'vitest';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import { commitCard } from '../lib/hover/commitCard';
import { uncommittedCard } from '../lib/hover/uncommittedCard';
import type { HoverCommit, HoverFrame } from '../types/hoverCard';
import { HOSTILE_TEXTS } from '@plumbline/tools/src/__tests__/helpers/hostileTexts';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts/constants/commitActs';
import {
  commitOf,
  decoded,
  frameOf,
  REPOSITORY,
  seen,
} from './helpers/hoverValues';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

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
const MERGED = {
  number: 12,
  url: `${REPOSITORY}/pull/12`,
  title: 'Measure walls',
  state: 'merged' as const,
};
const LONG = Array.from({ length: 30 }, (_, at) => `word${at}`).join(' ');

describe('the card of the hover', () => {
  it('tells who, what, the tools, the pull requests and the change, in this order', () => {
    const shown = read({
      body: 'One\n\nTwo',
      trace: GRADE_TRACES.confirmed,
      change: { removed: '  a - b;', added: '  a + b;' },
    });
    expect(shown).toEqual([
      '(picture) Ann Example (calendar) *3 days ago (Dec 19, 2026)* (git-merge) #12',
      'Measure the lean',
      'One',
      'Two',
      TOOLS,
      '---',
      '(git-merge) PR #12 Confirmed',
      '---',
      '```diff',
      '- a - b;',
      '+ a + b;',
      '```',
    ]);
  });

  it('makes no code block of a title that starts with a tab', () => {
    expect(card({ info: infoOf('\t    Fix it ') }).split('\n\n')[2]).toBe(
      'Fix it',
    );
  });

  it('has no place for a picture that is not wanted, and never shows a mail address', () => {
    expect(seen(card())).toMatch(/^\(picture\) Ann Example/);
    const { picture, ...unpictured } = commitOf();
    expect(picture).toBeDefined();
    expect(seen(commitCard(unpictured, frameOf()))).toMatch(/^Ann Example/);
    expect(card()).not.toContain('example.invalid');
  });

  it('names the pull request beside the author, also when the title does', () => {
    const first = (summary: string, trace: PullTrace) =>
      read({ info: infoOf(summary), trace })[0];
    const merged = { ...GRADE_TRACES.confirmed, pulls: [MERGED] };
    expect(first('Fix', GRADE_TRACES.unconfirmed)).toMatch(
      /\(git-merge\) #12$/,
    );
    expect(first('Fix (#12)', merged)).toMatch(/\(git-merge\) #12$/);
    expect(first('Fix', GRADE_TRACES.none)).not.toContain('#');
  });

  it('names none beside the author at the end of a clone, only with the doubt below', () => {
    const shown = read({ trace: GRADE_TRACES.confirmed, isCloneEnd: true });
    expect(shown[0]).toBe(
      '(picture) Ann Example (calendar) *3 days ago (Dec 19, 2026)*',
    );
    expect(shown.slice(-2)).toEqual([
      '(git-merge) PR #12 Confirmed',
      '(info) This clone ends at this commit, so the line can be older',
    ]);
  });

  it('leaves out a date that is none', () => {
    const info = { ...infoOf('Fix'), authorTime: 10_000_000_000_000 };
    expect(read({ info })[0]).toMatch(/\(calendar\) \*just now\*/);
  });

  it('gives up the date in a narrow row first, then the end of the name', () => {
    const rowOf = (authorName: string) =>
      read({
        info: { ...infoOf('Fix'), authorName },
        trace: GRADE_TRACES.confirmed,
      })[0];
    expect(rowOf('Ann '.repeat(10))).toMatch(
      /Ann \(cal.*\*3 days ago\* .*#12$/,
    );
    expect(rowOf('Ann '.repeat(80))).toMatch(
      /Ann… \(calendar\) \*3 days ago\* .*#12$/,
    );
    const own = rowOf(`${'Ann '.repeat(80)}(You)`) ?? '';
    // A piece of the user's own name says less than the word for them.
    expect(own).toMatch(/^\(picture\) You \(calendar\) \*3 days ago\* .*#12$/);
  });

  it('is held at its width by what takes no height, between two paragraphs', () => {
    const held = (markdown: string) =>
      markdown
        .split('\n\n')
        .findIndex((part) =>
          /^<img [^>]*align="left" width="360" height="0">$/.test(part),
        );
    const frame = { leastWidth: 30 };
    expect(held(card({}, frame))).toBe(1);
    // A card that is short of room has the title in the first paragraph.
    const full = { info: infoOf(LONG), body: LONG, trace: GRADE_TRACES.none };
    const letters = { size: 12, line: 40 };
    expect(held(card(full, { ...frame, letters }))).toBe(1);
    const { target } = commitOf();
    const tools = { hasPrevious: false, hasHistory: false };
    const mine = { target, tools, userName: 'Ann' };
    expect(held(uncommittedCard(mine, frameOf(frame)))).toBe(1);
  });

  it('gives way as a whole: one row more leaves room for one pull request', () => {
    const pulls = [12, 11, 10].map((number) => ({ ...MERGED, number }));
    const trace = { ...GRADE_TRACES.confirmed, pulls };
    const full = {
      info: infoOf(LONG.slice(0, 100)),
      body: LONG,
      change: { removed: 'a', added: 'b' },
    };
    expect(card({ ...full, trace })).not.toContain('2 more');
    const more = card({ ...full, trace: { ...trace, localNumber: 7 } });
    expect(more).toContain('[2 more]');
    expect(more).toContain('```diff');
  });

  it('leaves out the tools that could do nothing', () => {
    expect(read({ hasPrevious: false })[2]).not.toContain('git-compare');
    expect(read({ places: { commits: new Map() } })[2]).not.toContain('github');
  });

  it('passes the line and its commit to every tool, and names them', () => {
    const args = encodeURIComponent(JSON.stringify([commitOf().target]));
    const { actions } = COMMIT_ACTS;
    for (const [command, { text }] of [
      ['open', actions.openCommit],
      ['copy', actions.copyCommitId],
      ['previous', actions.previousChange],
      ['graph', actions.showInGraph],
      ['history', actions.fileHistory],
      ['github', actions.commitOnGithub],
    ] as const) {
      expect(decoded(card())).toContain(
        `](command:${command}?${args} "${text}")`,
      );
      const isNamed = card().includes(`alt="${text}"`);
      expect(command === 'open' || isNamed, text).toBe(true);
    }
  });

  it('tells with the commit id that an ignored revision was passed over', () => {
    const tip = /"Open Commit\. Blame skipped [^"]*"/;
    expect(decoded(card({ isIgnored: true }))).toMatch(tip);
    expect(decoded(card())).not.toMatch(tip);
    expect(read({ isIgnored: true })).toEqual(read());
  });

  it('shows a new line alone, and cuts a long one', () => {
    const shown = read({ change: { added: `\t${'x'.repeat(99)}` } });
    expect(shown.at(-2)).toMatch(/^\+ x+…$/);
    expect(shown.at(-2)?.length).toBe(66);
    expect(shown.at(-3)).toBe('```diff');
  });

  it('keeps texts of others inert in every row', () => {
    for (const text of HOSTILE_TEXTS) {
      // Another one than that of the commit, which would have only its number.
      const title = `B ${text} `;
      const shown = card({
        info: { ...infoOf(text), authorName: text },
        body: text,
        trace: { ...GRADE_TRACES.confirmed, pulls: [{ ...MERGED, title }] },
        change: { removed: text, added: '```' },
      });
      const [above = '', code] = shown.split('```diff\n');
      expect(code).toBe([`- ${text}`, '+ ```', '```'].join('\n'));
      const targets = [...above.matchAll(/\]\(([^ ]*) "/g)].map(([, to]) => to);
      const foreign = targets.filter(
        (to = '') =>
          !/^(command:[a-z-]+\?|https:\/\/github\.com\/o\/r\/)/.test(to),
      );
      // What is left are addresses the text shows, each as a whole.
      for (const to of foreign) {
        expect(decodeURIComponent(to ?? ''), text).toMatch(/^https:\/\//);
        expect(text).toContain(to);
      }
      const images = [...above.matchAll(/<img src="([^"]*)"/g)];
      expect(images.every(([, from]) => from?.startsWith('data:'))).toBe(true);
      expect(above.replace(/<img [^>]*>|<\/?span[^>]*>|<br>/g, '')).not.toMatch(
        /[<>]/,
      );
      expect(seen(above)).toContain(text.slice(0, 20));
      expect(seen(above)).toContain(`(git-merge) B ${text.slice(0, 20)}`);
    }
  });

  it('shows nothing of a text that turns or breaks a line', () => {
    const turned = `An${String.fromCodePoint(0x202e)}n\n\nB`;
    const shown = read({
      info: { ...infoOf(turned), authorName: turned },
      trace: {
        ...GRADE_TRACES.confirmed,
        pulls: [{ ...MERGED, title: `${turned} C` }],
      },
      change: { added: turned },
    });
    expect(shown[0]).toContain('(picture) Ann B (calendar)');
    expect(shown[1]).toBe('Ann B');
    expect(shown.at(-5)).toContain('(git-merge) Ann B C #12');
    expect(shown.at(-2)).toBe('+ AnnB');
  });

  it('keeps the rows of the closed card when the message is open', () => {
    const more = {
      info: infoOf(LONG.slice(0, 100)),
      body: LONG,
      trace: { ...GRADE_TRACES.confirmed, pulls: [MERGED, MERGED, MERGED] },
      change: { removed: 'a', added: 'b' },
    };
    const below = (isExpanded: boolean) => {
      const view = { isExpanded, hasAllPulls: false };
      const rows = read(more, { view });
      return rows.slice(rows.indexOf(TOOLS));
    };
    expect(below(true)).toEqual(below(false));
    expect(below(true)).toContain('```diff');
  });

  it('has the same rows for a line that is not committed, as far as they are known', () => {
    const { target } = commitOf();
    const tools = { hasPrevious: true, hasHistory: true };
    const { changedAt, ...bare } = {
      ...{ changedAt: frameOf().nowSeconds - 600, picture: 'data:own' },
      userName: 'Ann (You)',
      ...{ target: { ...target, commit: '0'.repeat(40) }, tools },
    };
    const change = { removed: '  a - b;', added: '  a + b;' };
    const whole = uncommittedCard({ ...bare, changedAt, change }, frameOf());
    expect(seen(whole).split('\n')).toEqual([
      '(picture) Ann (You) (calendar) *10 minutes ago (Dec 22, 2026)*',
      'Not committed yet',
      '(git-compare) (history)',
      ...['---', '```diff', '- a - b;', '+ a + b;', '```'],
    ]);
    expect(decoded(whole)).toContain('title="When the file was last changed"');
    const none = { hasPrevious: false, hasHistory: false };
    const least = uncommittedCard({ ...bare, tools: none }, frameOf());
    expect(seen(least)).toBe('(picture) Ann (You)\nNot committed yet');
  });
});
