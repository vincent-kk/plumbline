// filid:contract AC-pr-view-branch
import { describe, expect, it } from 'vitest';
import { createPageModel } from '../lib/model/createPageModel';
import { branchLine } from '../lib/words/branchLine';
import { switchOffer } from '../lib/words/switchOffer';
import type { BranchButton, PullShown } from '../types/told';

const pullOf = (id: string): PullShown => ({
  about: {
    ...{ id, number: 1, title: 'Work', updatedAt: 0, state: 'open' },
    ...{ unsent: 0, branch: 'work', base: 'main', isMine: false, files: 0 },
    ...{ additions: 0, deletions: 0, commits: 0, bodyHtml: '', missing: [] },
  },
  ...{ commits: [], told: [], isRenewing: false, isBehind: false, of: '' },
});

describe('the button for the branch', () => {
  it('has an icon that says what a press does, or why it does nothing', () => {
    const there = { act: 'switch', to: 'feat/blas' } as const;
    const back = { act: 'back', to: 'main', on: 'pr/7' } as const;
    const offers = [
      { button: there, isSwitching: false },
      { button: there, isSwitching: true },
      { button: back, isSwitching: false },
      { button: back, isSwitching: true },
      { button: { act: 'none', on: 'feat/blas' }, isSwitching: false },
    ] as const;
    expect(offers.map(switchOffer)).toEqual([
      { label: 'Switch to “feat/blas”', isOpen: true },
      { label: 'Switching to “feat/blas”', isOpen: false },
      { label: 'You are on “pr/7”', isOpen: false },
      { label: 'Going back to “main”', isOpen: false },
      { label: 'You are on “feat/blas”', isOpen: false },
    ]);
    expect(switchOffer({ isSwitching: false })).toBeUndefined();
  });

  it('has a line that says where git goes, and then where the user is', () => {
    const there = { act: 'switch', to: 'feat/blas' } as const;
    const back = { act: 'back', to: 'main', on: 'pr/7' } as const;
    const none = { act: 'none', on: 'feat/blas' } as const;
    const read = (button: BranchButton, isSwitching = false) => {
      const line = branchLine({ button, isSwitching });
      return (
        line && [
          `${line.words} ${line.label.name}`,
          line.button?.name,
          line.button?.act === 'back' && line.button.words,
        ]
      );
    };
    expect(read(there)).toBeUndefined();
    expect(read(there, true)).toEqual([
      ...['Switching to feat/blas', 'Stop switching to “feat/blas”', false],
    ]);
    expect(read(back)).toEqual([...['On pr/7', 'Back to “main”', 'Back to']]);
    expect(read(back, true)).toEqual([
      ...['Going back to main', 'Stop switching to “main”', false],
    ]);
    expect(read(none)).toEqual(['On feat/blas', undefined, false]);
    expect(branchLine({ isSwitching: false })).toBeUndefined();
    const commit = { ...back, to: 'c7e8077', isCommit: true } as const;
    expect(
      [commit, back].map((button) => {
        const line = branchLine({ button, isSwitching: false });
        const to = line?.button;
        return [line?.label.icon, to?.act === 'back' && to.label.icon];
      }),
    ).toEqual([
      ['git-branch', 'git-commit'],
      ['git-branch', 'git-branch'],
    ]);
  });

  it('is that of the pull request that is shown, and is told anew for another one', () => {
    const model = createPageModel();
    expect(model.branch).toBeUndefined();
    model.take({ kind: 'pull', pull: pullOf('PR_1') });
    const button = { act: 'switch', to: 'work' } as const;
    model.take({ kind: 'branch', button, isSwitching: false });
    model.take({ kind: 'pull', pull: pullOf('PR_1') });
    expect(model.branch?.button).toEqual(button);
    model.take({ kind: 'pull', pull: pullOf('PR_2') });
    expect(model.branch).toBeUndefined();
  });
});
