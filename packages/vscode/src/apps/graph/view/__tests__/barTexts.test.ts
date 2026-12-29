// filid:contract AC-graph-view-bar
import { describe, expect, it } from 'vitest';
import { barTexts } from '../lib/words/barTexts';

const COMMIT = 'a'.repeat(40);
const MAIN = { kind: 'branch', name: 'main', commit: COMMIT } as const;

describe('what the bar says of the branch', () => {
  it('is how many commits come and go, and whether there are any', () => {
    const texts = barTexts(MAIN, { ahead: 1, behind: 120 });
    expect(texts).toEqual({
      ...{ isOnBranch: true, isSomewhere: true },
      pull: { title: 'Pull 120 commits', isWaiting: true },
      push: { title: 'Push 1 commit', isWaiting: true },
      goTo: expect.stringMatching(/^Go to .*main/),
    });
    expect(barTexts(MAIN, { ahead: 99, behind: 0 })).toMatchObject({
      pull: { title: 'Pull', isWaiting: false },
      push: { isWaiting: true },
    });
    expect(barTexts(MAIN, undefined).push).toEqual({
      title: 'Push',
      isWaiting: false,
    });
  });

  it('is that the remote has the branch no more, without a dot', () => {
    const gone = 'refs/remotes/origin/topic';
    const texts = barTexts(MAIN, undefined, gone);
    expect([texts.pull, texts.push]).toEqual([
      {
        title: 'Pull: “origin/topic” is no longer on the remote',
        isWaiting: false,
      },
      { title: 'Push', isWaiting: false },
    ]);
    const detached = { kind: 'detached', commit: COMMIT } as const;
    expect(barTexts(detached, undefined, gone).pull.title).toBe(
      'Pull: no branch is checked out',
    );
  });

  it('is why nothing can be pulled or pushed, whatever was counted before', () => {
    const counts = { ahead: 2, behind: 3 };
    expect(barTexts({ kind: 'detached', commit: COMMIT }, counts)).toEqual({
      ...{ isOnBranch: false, isSomewhere: true },
      pull: { title: 'Pull: no branch is checked out', isWaiting: false },
      push: { title: 'Push: no branch is checked out', isWaiting: false },
      goTo: 'Go to HEAD',
    });
    const texts = barTexts({ kind: 'unborn', name: 'main' }, undefined);
    expect([texts.isSomewhere, texts.goTo]).toEqual([
      ...[false, 'Go to the current commit: the branch has no commits yet'],
    ]);
    expect(barTexts(undefined, undefined)).toMatchObject({
      ...{ isOnBranch: false, isSomewhere: false },
      pull: { title: 'Pull: the graph is still being read' },
    });
  });
});
