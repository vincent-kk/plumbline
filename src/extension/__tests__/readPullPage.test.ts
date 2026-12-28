import { describe, expect, it } from 'vitest';
import { readPullPage } from '../lib/commands/readPullPage';

describe('the pull request of a button', () => {
  it('is told from a link to a line and from no argument', () => {
    const page = {
      worktree: { root: '/r' },
      url: 'https://github.com/o/r/pull/1',
    };
    expect(readPullPage(page)).toEqual(page);
    for (const other of [
      undefined,
      null,
      { uri: 'file:///a', line: 1 },
      { ...page, url: 1 },
      { url: page.url },
    ]) {
      expect(readPullPage(other)).toBeUndefined();
    }
  });
});
