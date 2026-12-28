// filid:contract AC-graph-data-choice
import { describe, expect, it } from 'vitest';
import { chooseRefs } from '../lib/refs/chooseRefs';
import type { GraphRefs, RefChoice } from '../types/graphRefs';

const DAY = 86_400;
const NOW = 1000 * DAY;
const branch = (name: string, commit: string, days = 0) => ({
  ref: `refs/heads/${name}`,
  name,
  commit,
  committedAt: NOW - days * DAY,
});
const remote = (from: string, name: string, commit: string, days = 0) => ({
  ...branch(name, commit, days),
  ref: `refs/remotes/${from}/${name}`,
  remote: from,
});
const REFS: GraphRefs = {
  head: { kind: 'branch', name: 'main', commit: 'c-main' },
  branches: [
    branch('main', 'c-main', 400),
    branch('old', 'c-old', 91),
    branch('new', 'c-new', 90),
  ],
  remoteBranches: [
    remote('origin', 'main', 'c-main', 400),
    remote('origin', 'far', 'c-far'),
    remote('fork', 'old', 'c-fork', 91),
  ],
  tags: [{ name: 'v1', commit: 'c-tag' }],
  stashes: [
    { name: 'stash@{0}', message: 'WIP', commit: 'c-stash', parent: 'c-main' },
  ],
  unreadable: ['refs/heads/lost'],
};
const choose = (choice: RefChoice, refs = REFS) => {
  const chosen = chooseRefs(refs, choice, NOW);
  const names = [
    ...chosen.refs.branches.map(({ ref }) => ref.slice('refs/heads/'.length)),
    ...chosen.refs.remoteBranches.map(({ ref }) => ref.slice('refs/'.length)),
    ...chosen.refs.tags.map(({ name }) => name),
    ...chosen.refs.stashes.map(({ name }) => name),
  ];
  return { starts: chosen.starts, names, missing: chosen.missing };
};
const FAR = ['remotes/origin/main', 'remotes/origin/far', 'remotes/fork/old'];

describe('the references to see', () => {
  it('are all of them without a choice, each commit once', () => {
    expect(choose({})).toEqual({
      starts: [
        'c-main',
        'c-old',
        'c-new',
        'c-far',
        'c-fork',
        'c-tag',
        'c-stash',
      ],
      names: ['main', 'old', 'new', ...FAR, 'v1', 'stash@{0}'],
      missing: [],
    });
  });

  it.each<[string, RefChoice, string[], string[]]>([
    [
      'local branches but the present one',
      { hidesLocalBranches: true },
      ['c-main', 'c-far', 'c-fork', 'c-tag', 'c-stash'],
      ['main', ...FAR, 'v1', 'stash@{0}'],
    ],
    [
      'remote branches',
      { hidesRemoteBranches: true },
      ['c-main', 'c-old', 'c-new', 'c-tag', 'c-stash'],
      ['main', 'old', 'new', 'v1', 'stash@{0}'],
    ],
    [
      'the branches of one remote',
      { hiddenRemotes: ['origin'] },
      ['c-main', 'c-old', 'c-new', 'c-fork', 'c-tag', 'c-stash'],
      ['main', 'old', 'new', 'remotes/fork/old', 'v1', 'stash@{0}'],
    ],
    [
      'tags and stashes',
      { hidesTags: true, hidesStashes: true },
      ['c-main', 'c-old', 'c-new', 'c-far', 'c-fork'],
      ['main', 'old', 'new', ...FAR],
    ],
    [
      'branches older than 90 days, but not the present one',
      { inactiveDays: 90 },
      ['c-main', 'c-new', 'c-far', 'c-tag', 'c-stash'],
      ['main', 'new', 'remotes/origin/far', 'v1', 'stash@{0}'],
    ],
  ])('can be without %s', (_, choice, starts, names) => {
    expect(choose(choice)).toEqual({ starts, names, missing: [] });
  });

  it('keep the commit of a head that is on no branch', () => {
    const head = { kind: 'detached', commit: 'c-head' } as const;
    const hidden = { hidesLocalBranches: true, hidesRemoteBranches: true };
    const { starts, names } = choose(
      { ...hidden, hidesTags: true, hidesStashes: true },
      { ...REFS, head },
    );
    expect([starts, names]).toEqual([['c-head'], []]);
    const unborn = { kind: 'unborn', name: 'x' } as const;
    expect(choose(hidden, { ...REFS, head: unborn }).starts).toEqual([
      'c-tag',
      'c-stash',
    ]);
  });

  it('are only the branches the user picked, whatever else is hidden', () => {
    const picked = ['refs/heads/old', 'refs/remotes/origin/far'];
    const choice = {
      onlyBranches: picked,
      inactiveDays: 1,
      hidesRemoteBranches: true,
    };
    // The tags are still named where one of these commits has one.
    expect(choose(choice)).toEqual({
      starts: ['c-old', 'c-far'],
      names: ['old', 'remotes/origin/far', 'v1'],
      missing: [],
    });
    expect(choose({ ...choice, hidesTags: true }).names).not.toContain('v1');
  });

  it('go on without a picked branch that is gone, and with all when none is left', () => {
    const [gone, old] = ['refs/heads/gone', 'refs/heads/old'];
    expect(choose({ onlyBranches: [gone, old] })).toMatchObject({
      starts: ['c-old'],
      missing: [gone],
    });
    expect(choose({ onlyBranches: [gone], hidesTags: true })).toEqual({
      ...choose({ hidesTags: true }),
      missing: [gone],
    });
    expect(choose({ onlyBranches: [] })).toEqual(choose({}));
  });

  it('names what could not be read, whatever is hidden', () => {
    for (const choice of [{}, { hidesLocalBranches: true }]) {
      const { refs } = chooseRefs(REFS, choice, NOW);
      expect(refs.unreadable).toEqual(['refs/heads/lost']);
    }
  });
});
