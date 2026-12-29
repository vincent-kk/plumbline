// filid:contract AC-repo-change-kinds
import { describe, expect, it } from 'vitest';
import { classifyChange } from '../lib/watch/classifyChange';

const main = { gitDir: '/r/.git', commonDir: '/r/.git' };
const linked = { gitDir: '/r/.git/worktrees/l', commonDir: '/r/.git' };
const none = { head: false, refs: false, shallow: false, grafts: false };

describe('classifyChange', () => {
  it.each([
    ['HEAD', main, '/r/.git/HEAD', { head: true }],
    ['HEAD.lock', main, '/r/.git/HEAD.lock', { head: true }],
    ['a loose reference', main, '/r/.git/refs/heads/main.lock', { refs: true }],
    ['a remote reference folder', main, '/r/.git/refs/remotes', { refs: true }],
    ['packed-refs', main, '/r/.git/packed-refs.lock', { refs: true }],
    [
      'a reftable table',
      main,
      '/r/.git/reftable/0x01.ref',
      { head: true, refs: true },
    ],
    ['shallow', main, '/r/.git/shallow.lock', { shallow: true }],
    ['info/grafts', main, '/r/.git/info/grafts', { grafts: true }],
    [
      'the linked worktree HEAD',
      linked,
      '/r/.git/worktrees/l/HEAD',
      { head: true },
    ],
    [
      'a branch seen from a linked worktree',
      linked,
      '/r/.git/refs/heads/x',
      { refs: true },
    ],
    [
      'the linked worktree reftable',
      linked,
      '/r/.git/worktrees/l/reftable/0x02.ref',
      { head: true, refs: true },
    ],
  ])('maps %s to its flag', (_label, dirs, changed, flags) => {
    expect(classifyChange(dirs, changed)).toEqual({ ...none, ...flags });
  });

  it('counts what a branch follows, and what another worktree has, as references', () => {
    const paths: [typeof main, string][] = [
      [main, '/r/.git/config.lock'],
      [linked, '/r/.git/config'],
      [main, '/r/.git/worktrees/l/HEAD.lock'],
      [linked, '/r/.git/worktrees/other/HEAD'],
      [linked, '/r/.git/worktrees/other/reftable/0x02.ref'],
      // The main worktree is another one for a linked worktree.
      [linked, '/r/.git/HEAD'],
    ];
    for (const [dirs, changed] of paths) {
      const found = classifyChange(dirs, changed);
      expect(found, changed).toEqual({ ...none, refs: true });
    }
  });

  it('ignores objects, the index, the reflog and the index of another worktree', () => {
    const ignored: Array<
      [string, { gitDir: string; commonDir: string }, string]
    > = [
      ['an object', main, '/r/.git/objects/ab/cdef'],
      ['the index', main, '/r/.git/index'],
      ['the reflog of HEAD', main, '/r/.git/logs/HEAD'],
      [
        'the index of another worktree',
        linked,
        '/r/.git/worktrees/other/index',
      ],
      [
        'a setting of one worktree',
        main,
        '/r/.git/worktrees/l/config.worktree',
      ],
    ];
    for (const [label, dirs, changed] of ignored) {
      expect(classifyChange(dirs, changed), label).toEqual(none);
    }
  });

  it('sets every flag for an event without a file name', () => {
    expect(classifyChange(main, undefined)).toEqual({
      head: true,
      refs: true,
      shallow: true,
      grafts: true,
    });
  });
});
