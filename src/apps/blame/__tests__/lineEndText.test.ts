// filid:contract AC-blame-view-line-end-text
import { describe, expect, it } from 'vitest';
import { lineEndText } from '../lib/format/lineEndText';
import { uncommittedText } from '../lib/format/uncommittedText';

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0) / 1000;
const DAY = 24 * 60 * 60;
const info = {
  authorName: 'Ann Example',
  authorMail: 'kim@example.invalid',
  authorTime: NOW - 3 * DAY,
  summary: 'Fix the parser',
};

describe('the text of the line end', () => {
  it('truncates summaries, and builds the line end', () => {
    const end = (summary: string) =>
      lineEndText({ ...info, summary }, NOW).split(' · ')[1];
    expect(end('a'.repeat(50))).toBe('a'.repeat(50));
    expect(end(`${'é'.repeat(49)}xy`)).toBe(`${'é'.repeat(49)}…`);
    expect(end('벽'.repeat(25))).toBe('벽'.repeat(25));
    expect(end('벽'.repeat(26))).toBe(`${'벽'.repeat(24)}…`);
    expect(lineEndText(info, NOW)).toBe(
      'Ann Example, 3 days ago · Fix the parser',
    );
    const own = { ...info, authorName: 'Ann Example (You)' };
    expect(lineEndText(own, NOW)).toBe('You, 3 days ago · Fix the parser');
  });

  it('names the user on a line that is not committed, and the time when it is known', () => {
    const end = (changedAt?: number) => uncommittedText(NOW, changedAt);
    expect(end(NOW - 600)).toBe('You, 10 minutes ago · Not committed yet');
    expect(end(NOW)).toBe('You, just now · Not committed yet');
    expect(end()).toBe('You · Not committed yet');
  });
});
