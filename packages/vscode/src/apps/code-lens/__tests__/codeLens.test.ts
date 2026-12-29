// filid:contract AC-code-lens-texts
import { describe, expect, it } from 'vitest';
import {
  type CommitInfo,
  isUncommitted,
  lineGroup,
} from '@plumbline/core/tools/blame-engine';
import { authorsTitle } from '../lib/authorsTitle';
import { symbolCommits } from '../lib/symbolCommits';
import { createReadNames } from '../lib/createReadNames';
import { symbolSummary, type SymbolSummary } from '../lib/symbolSummary';
import { timeTitle } from '../lib/timeTitle';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const C = 'c'.repeat(40);
const ZERO = '0'.repeat(40);
const NOW = 1_800_000_000;
const DAY = 86_400;
const titlesOf = (summary: SymbolSummary) => [
  authorsTitle(summary),
  timeTitle(summary, NOW),
];
const group = (commit: string, finalLine: number, count: number) => ({
  commit,
  origLine: finalLine,
  finalLine,
  count,
});
const info = (name: string, mail: string, daysAgo: number): CommitInfo => ({
  authorName: name,
  authorMail: mail,
  authorTime: NOW - daysAgo * DAY,
  summary: 's',
});
/** Lines 1-10: A on 1-4 (Ann), B on 5-7 (Bo), C on 8-9 (Ann under another name), 10 uncommitted. */
const BLAME = {
  lineCount: 10,
  groups: [group(A, 1, 4), group(B, 5, 3), group(C, 8, 2), group(ZERO, 10, 1)],
};
const INFOS = new Map([
  [A, info('Ann', 'ann@example.invalid', 90)],
  [B, info('Bo', 'bo@example.invalid', 3)],
  [C, info('Ann Lee', 'ANN@example.invalid', 40)],
]);

describe('code lenses', () => {
  it('takes the latest change by author time and counts authors by mapped mail', () => {
    const summary = symbolSummary(BLAME, 0, 9, INFOS);
    expect(summary.latest).toMatchObject({ commit: B, line: 4 });
    // Ann under two names, and Bo, who wrote the latest one.
    expect(summary.others).toBe(1);
    expect(summary.uncommittedOnly).toBe(false);
  });

  it('knows a symbol whose lines are all uncommitted', () => {
    expect(symbolSummary(BLAME, 9, 9, INFOS)).toMatchObject({
      uncommittedOnly: true,
      others: 0,
    });
  });

  it('writes who made the latest change, how many others wrote the lines, and when it was', () => {
    expect(titlesOf(symbolSummary(BLAME, 0, 9, INFOS))).toEqual([
      'Bo and 1 other',
      '3 days ago',
    ]);
    const three = new Map([
      ...INFOS,
      [C, info('Cy', 'cy@example.invalid', 40)],
    ]);
    expect(titlesOf(symbolSummary(BLAME, 0, 9, three))[0]).toBe(
      'Bo and 2 others',
    );
    expect(titlesOf(symbolSummary(BLAME, 0, 3, INFOS))).toEqual([
      'Ann',
      '3 months ago',
    ]);
  });

  it('writes an uncommitted symbol as not committed yet, with its icon', () => {
    expect(titlesOf(symbolSummary(BLAME, 9, 9, INFOS))).toEqual([
      '',
      '$(edit)\xa0Not committed yet',
    ]);
  });

  it('writes nothing while the names are unknown', () => {
    expect(titlesOf(symbolSummary(BLAME, 0, 9, new Map()))).toEqual(['', '']);
  });

  it('gives read names once every commit was read, one without a name too', () => {
    const names = createReadNames();
    const record = { shownAt: 0 };
    const info = INFOS.get(A)!;
    names.keep(record, [A, C], new Map([[A, info]]));
    expect(names.of(record, [A, C])).toEqual(new Map([[A, info]]));
    expect(names.of(record, [A, B]).size).toBe(0);
    expect(names.of({ shownAt: 0 }, [A]).size).toBe(0);
  });

  it('names who made the latest change also when another one wrote more lines', () => {
    const blame = { lineCount: 5, groups: [group(B, 1, 1), group(A, 2, 4)] };
    expect(titlesOf(symbolSummary(blame, 0, 4, INFOS))).toEqual([
      'Bo and 1 other',
      '3 days ago',
    ]);
  });

  it('marks the user behind the name', () => {
    const mine = { ...INFOS.get(B)!, authorName: '$(x) Bo (You)' };
    const infos = new Map([...INFOS, [B, mine]]);
    expect(authorsTitle(symbolSummary(BLAME, 0, 9, infos))).toBe(
      '\\$(x) Bo (You) and 1 other',
    );
    expect(authorsTitle(symbolSummary(BLAME, 4, 6, infos))).toBe(
      '\\$(x) Bo (You)',
    );
  });

  it('sum the same as line by line, in any table and any part of it', () => {
    const commits = [A, B, C, ZERO];
    const infos = new Map([...INFOS].slice(0, 2));
    // The same tables each time.
    let seed = 7;
    const random = (most: number) =>
      (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) % most;
    for (let round = 0; round < 300; round++) {
      const groups: ReturnType<typeof group>[] = [];
      let line = 1;
      while (line < 25) {
        // What has not arrived yet is a gap.
        line += random(4) === 0 ? random(4) : 0;
        const count = 1 + random(5);
        groups.push(group(commits[random(4)]!, line, count));
        line += count;
      }
      const blame = { lineCount: line - 1, groups };
      const start = random(28);
      const end = start - 1 + random(12);
      const lines = Array.from({ length: end - start + 1 }, (_, at) => ({
        line: start + at,
        commit: lineGroup(blame, start + at + 1)?.commit ?? ZERO,
      })).filter(({ commit }) => !isUncommitted(commit));
      const known = lines.flatMap(({ commit, line: at }) => {
        const about = infos.get(commit);
        return about === undefined ? [] : [{ commit, info: about, line: at }];
      });
      const newest = Math.max(
        ...known.map(({ info: { authorTime } }) => authorTime),
      );
      const latest = known.find(
        ({ info: about }) => about.authorTime === newest,
      );
      const people = new Set(known.map(({ info: about }) => about.authorMail));
      expect(symbolCommits(blame, start, end)).toEqual([
        ...new Set(lines.map(({ commit }) => commit)),
      ]);
      expect(symbolSummary(blame, start, end, infos)).toEqual({
        ...(latest && { latest }),
        others: Math.max(people.size - 1, 0),
        uncommittedOnly: lines.length === 0,
      });
    }
  });
});
