// filid:contract AC-graph-view-standing
import { describe, expect, it } from 'vitest';
import { standingOf } from '../lib/operations/standingOf';

describe('what is told as long as it is so', () => {
  const changes = { changed: 0, untracked: 0, conflicted: 0 };
  const whole = { reading: 'whole', rows: 3 } as const;

  it('is nothing in a usual repository', () => {
    expect(standingOf(changes, { unreadable: [] }, whole)).toEqual([]);
    expect(standingOf(changes, undefined, undefined)).toEqual([]);
  });

  it('is what git is in the middle of, with buttons only for what they can end', () => {
    const pending = (operation: 'merge' | 'bisect' | 'am', conflicted = 0) =>
      standingOf(
        ...([{ ...changes, conflicted, operation }, undefined] as const),
        ...([whole] as const),
      )[0];
    expect(pending('merge', 2)).toMatchObject({
      text: 'The merge waits: 2 files are in conflict',
      ...{ acts: ['resolve', 'abort'], canClose: false },
    });
    expect(pending('merge')?.acts).toEqual(['continue', 'abort']);
    expect([pending('am')?.acts, pending('bisect')?.acts]).toEqual([[], []]);
    expect(pending('bisect')?.text).toContain('only a terminal can end');
  });

  it('leaves several commits to a terminal, since going on could leave one of them out', () => {
    const several = { operation: 'cherry-pick', isSeveral: true } as const;
    const told = (conflicted: number) =>
      standingOf({ ...changes, ...several, conflicted }, undefined, whole)[0];
    const way =
      'It has several commits, so go on in a terminal with git cherry-pick --continue';
    expect(told(0)).toMatchObject({
      ...{ text: `The cherry-pick waits. ${way}`, acts: ['abort'] },
    });
    expect(told(1)).toMatchObject({
      text: `The cherry-pick waits: 1 file is in conflict. ${way}`,
      acts: ['resolve', 'abort'],
    });
  });

  it('is a file in conflict also when git is in the middle of nothing, as after a stash', () => {
    const left = (conflicted: number) =>
      standingOf(
        ...([
          { ...changes, operation: undefined, conflicted },
          undefined,
        ] as const),
        ...([whole] as const),
      );
    expect([1, 2].map(left)).toMatchObject([
      [{ text: '1 file is in conflict', acts: ['resolve'], canClose: false }],
      [{ text: '2 files are in conflict', acts: ['resolve'] }],
    ]);
  });

  it('counts references that could not be read, and names the first two', () => {
    const unreadable = ['refs/heads/a', 'refs/tags/b', 'refs/heads/c'];
    const [told] = standingOf(changes, { unreadable }, whole);
    expect(told?.text).toMatch(/could not read 3 references: .a., .b.…$/);
  });

  it('is a failed read, a lost watch and a missing index', () => {
    const state = { reading: 'failed', rows: 0 } as const;
    const all = { ...state, isWatchLost: true, isUnindexed: true } as const;
    const tones = standingOf(changes, undefined, all).map(({ tone }) => tone);
    expect(tones).toEqual(['failed', 'attention', 'done']);
    const told = (error: 'fatal' | 'git-missing' | 'version-unsupported') =>
      standingOf(changes, undefined, { ...state, error })[0]?.text;
    expect(told('fatal')).toBe('git could not read the repository');
    expect(told('git-missing')).toMatch(/^Git not found/);
    expect(told('version-unsupported')).toMatch(/^Git 2\.50\.0 or later/);
  });

  it('is why no repository was found, or why one of them may be missing', () => {
    const told = (unfound: 'killed' | 'git-missing', place?: number) =>
      standingOf(
        ...([changes, undefined, undefined] as const),
        ...([{ unfound, ...(place !== undefined && { place }) }] as const),
      );
    expect(told('git-missing')).toMatchObject([
      { tone: 'failed', text: expect.stringMatching(/^Git not found/) },
    ]);
    expect(told('killed')).toMatchObject([
      { tone: 'failed', text: expect.stringMatching(/a repository\. Refresh/) },
    ]);
    expect(told('killed', 0)).toMatchObject([
      {
        ...{ tone: 'attention', canClose: true },
        text: expect.stringMatching(/may be missing here\. Refresh/),
      },
    ]);
  });
});
