// filid:contract AC-commit-details-selection
import { describe, expect, it } from 'vitest';
import { WORKTREE } from '#vscode/__tests__/helpers/fakeDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { createKeptWatch } from '../lib/selection/createKeptWatch';
import { createSelection } from '../lib/selection/createSelection';
import { subjectAt } from '../lib/selection/subjectAt';

const commit = (letter: string) => ({
  kind: 'commit' as const,
  worktree: WORKTREE,
  commit: letter.repeat(40),
});
const [A, B, C] = [commit('a'), commit('b'), commit('c')];

describe('the commit that is shown', () => {
  it('is that of the cursor', () => {
    const selection = createSelection();
    expect(selection.current()).toEqual({ kind: 'none' });
    selection.follow(A, 'f#1');
    expect([selection.current(), selection.kept()]).toEqual([A, undefined]);
    selection.follow({ kind: 'running' }, 'f#2');
    expect(selection.current()).toEqual({ kind: 'running' });
  });

  it('has the line of the cursor where the commit has it', () => {
    const file = { worktree: WORKTREE, path: Buffer.from('now.ts') };
    const standing = { ...A, isIgnored: false, isCloneEnd: true };
    const cursor = { uri: 'file:///repo/now.ts', line: 1, file, standing };
    const path = Buffer.from('old/ü.ts');
    const origin = { commit: A.commit, path, line: 9 };
    expect(subjectAt({ ...cursor, origin })).toEqual({
      ...standing,
      place: { path: 'old/ü.ts', line: 9 },
    });
    expect(subjectAt(cursor)).toEqual(standing);
    const running = { kind: 'running' as const };
    expect(subjectAt({ ...cursor, standing: running })).toEqual(running);
    expect(subjectAt(undefined)).toEqual({ kind: 'none' });
  });

  it('is an opened one until the cursor goes to another line', () => {
    const selection = createSelection();
    selection.follow(A, 'f#1');
    selection.choose(B);
    selection.follow(A, 'f#1');
    expect([selection.current(), selection.isPinned()]).toEqual([B, false]);
    expect(selection.kept()).toEqual(B);
    selection.follow(C, 'f#2');
    expect([selection.current(), selection.kept()]).toEqual([C, undefined]);
  });

  it('stays while it is pinned, but for one that is opened', () => {
    const selection = createSelection();
    selection.follow(A, 'f#1');
    selection.pin(B);
    selection.follow(A, 'f#2');
    expect([selection.current(), selection.isPinned()]).toEqual([B, true]);
    selection.choose(C);
    selection.follow(A, 'f#3');
    expect([selection.current(), selection.isPinned()]).toEqual([C, true]);
    selection.unpin();
    expect([selection.current(), selection.isPinned()]).toEqual([A, false]);
  });

  it('is looked up in the worktree that it is shown of, once', () => {
    const { authors, calls, pullRequests } = fakePullRequests();
    const watched: string[] = [];
    const watch = createKeptWatch({
      hoverSettings: () => ({ showAuthorPicture: true }),
      pullRequests: {
        ...pullRequests,
        watch: (view, wt, commits, details) => {
          watched.push(`${wt.gitDir} ${commits[0]?.[0]}`);
          pullRequests.watch(view, wt, commits, details);
        },
      },
    });
    const worktree = { ...WORKTREE, gitDir: '/other/.git' };
    watch(undefined);
    expect(calls).toEqual([]);
    [A, { ...A }, { ...A, worktree }, B].forEach(watch);
    expect(watched).toEqual([
      ...[`${WORKTREE.gitDir} a`, '/other/.git a', `${WORKTREE.gitDir} b`],
    ]);
    // Its author is shown with a picture.
    expect(authors.get('plumbline.sideBar')).toEqual([B.commit]);
    watch(undefined);
    watch(undefined);
    expect(calls.filter(([what]) => what === 'unwatch')).toHaveLength(1);
  });

  it('is looked up once more when the pictures of authors were turned on again', () => {
    const { calls, pullRequests } = fakePullRequests();
    const settings = { showAuthorPicture: false };
    const hoverSettings = () => ({ ...settings });
    const watch = createKeptWatch({ hoverSettings, pullRequests });
    const watches = () => calls.filter(([what]) => what === 'watch').length;
    const counts = [true, true, false, false, true, true].map((isOn) => {
      settings.showAuthorPicture = isOn;
      watch(A);
      return watches();
    });
    expect(counts).toEqual([1, 1, 1, 1, 2, 2]);
  });
});
