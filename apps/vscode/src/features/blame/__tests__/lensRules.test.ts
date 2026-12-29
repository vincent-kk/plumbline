// filid:contract AC-blame-view-rules
import { describe, expect, it } from 'vitest';
import { lineCommit } from '../lib/rules/lineCommit';
import { noteFor } from '../lib/rules/noteFor';
import { partialTable } from '../lib/rules/partialTable';
import { shouldHover } from '../lib/rules/shouldHover';
import { statusFor } from '../lib/rules/statusFor';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const blame = {
  lineCount: 5,
  groups: [
    { commit: A, origLine: 1, finalLine: 1, count: 2 },
    { commit: B, origLine: 1, finalLine: 3, count: 1 },
    { commit: A, origLine: 3, finalLine: 4, count: 2 },
  ],
};

describe('lens rules', () => {
  it.each([
    ['at the end of the decorated line', 'const answer = 42;', 18, true, true],
    [
      'after the end of the decorated line',
      'const answer = 42;   ',
      21,
      true,
      true,
    ],
    ['inside the text', 'const answer = 42;', 3, true, false],
    ['on an empty line', '', 0, true, false],
    ['on a blank line', '   ', 3, true, false],
    [
      'at the end of a line without the decoration',
      'const answer = 42;',
      18,
      false,
      false,
    ],
  ])('hovers %s: %s', (_label, text, character, decorated, expected) => {
    expect(shouldHover(text, character, decorated)).toBe(expected);
  });

  it('finds the commit of each line and nothing outside the table', () => {
    expect([1, 2, 3, 4, 5].map((line) => lineCommit(blame, line))).toEqual([
      A,
      A,
      B,
      A,
      A,
    ]);
    expect([0, 6].map((line) => lineCommit(blame, line))).toEqual([
      undefined,
      undefined,
    ]);
  });

  it('shows a status for every failure, and none for a file without a history', () => {
    expect(statusFor({ kind: 'dubious-ownership' })?.text).toBe(
      'Repository ownership mismatch',
    );
    expect(statusFor({ kind: 'deferred-partial-clone' })?.text).toBe(
      'Blame deferred',
    );
    expect(statusFor({ kind: 'git-missing' })?.text).toBe('Git not found');
    expect(statusFor({ kind: 'fetch-failed', reason: 'fatal' })?.text).toBe(
      'Blame fetch failed',
    );
    expect(statusFor({ kind: 'deferred-partial-clone' })?.fix?.act).toBe(
      'fetch',
    );
    expect(
      statusFor({ kind: 'version-unsupported', version: '2.40.0' })?.text,
    ).toBe('Git 2.50.0 or later required');
    expect([
      statusFor({ kind: 'no-key' }),
      statusFor({ kind: 'not-blameable' }),
      statusFor({ kind: 'cancelled' }),
    ]).toEqual([undefined, undefined, undefined]);
    const failures = [
      { kind: 'truncated' },
      { kind: 'killed', signal: 'SIGKILL' },
      { kind: 'fatal', code: 128, stderr: '' },
      { kind: 'spawn-failed', code: 'EAGAIN' },
    ] as const;
    failures.forEach((error) =>
      expect(statusFor(error)).toMatchObject({
        ...{ text: 'Blame failed', fix: { act: 'check' } },
      }),
    );
  });

  it('notes how an answer used the ignore file, and nothing without one', () => {
    const answer = (ignoreFile?: 'applied' | 'invalid') => ({
      blame,
      source: 'git' as const,
      ...(ignoreFile === undefined ? {} : { ignoreFile }),
    });
    expect(noteFor(answer('applied'))?.text).toBe('Ignoring revisions');
    expect(noteFor(answer('invalid'))?.text).toBe('Ignore file invalid');
    expect(noteFor(answer())).toBeUndefined();
    expect(noteFor(answer('applied'))?.tooltip).toContain(
      'plumbline.blame.useIgnoreRevsFile',
    );
  });

  it('reads the groups of a streaming blame in line order, with gaps where lines have not arrived', () => {
    const arrived = [
      { commit: B, origLine: 4, finalLine: 4, count: 2 },
      { commit: A, origLine: 1, finalLine: 1, count: 1 },
    ];
    const table = partialTable(arrived, 5);
    expect([1, 2, 3, 4, 5].map((line) => lineCommit(table, line))).toEqual([
      A,
      undefined,
      undefined,
      B,
      B,
    ]);
    expect(arrived[0]?.commit).toBe(B);
    // It is asked for at each step of a drawing, and is the same until more arrived.
    expect(partialTable(arrived, 5)).toBe(table);
    expect(partialTable(arrived, 6).lineCount).toBe(6);
    arrived.push({ commit: A, origLine: 3, finalLine: 3, count: 1 });
    expect(partialTable(arrived, 6).groups.map((one) => one.finalLine)).toEqual(
      arrived
        .map(({ finalLine }) => finalLine)
        .sort((one, other) => one - other),
    );
    expect(partialTable([], 6).groups).toEqual([]);
  });
});
