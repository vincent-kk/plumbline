// filid:contract AC-pr-view-arrival
import { describe, expect, it } from 'vitest';
import { arrivalAfter } from '../lib/model/arrivalAfter';
import type { BranchButton, BranchShown, PullShown } from '../types/told';

const THERE = { act: 'switch', to: 'feat/blas' } as const;
const BACK = { act: 'back', to: 'main', on: 'feat/blas' } as const;
const NONE = { act: 'none', on: 'feat/blas' } as const;
const told = (button?: BranchButton, isSwitching = false): BranchShown => ({
  ...{ kind: 'branch', isSwitching },
  ...(button && { button }),
});
const pullOf = (id: string) => ({ about: { id } }) as PullShown;
const after = (now: BranchShown, branch?: BranchShown) =>
  arrivalAfter(now, { branch, pull: pullOf('PR_1') });

describe('the arrival on the branch of a pull request', () => {
  it('is told once the branch is there, and not of what was so before', () => {
    expect(after(told(BACK), told(THERE, true))).toBe('begins');
    // Somebody switched in a terminal.
    expect(after(told(NONE), told(THERE))).toBe('begins');
    expect(after(told(BACK))).toBeUndefined();
    expect(after(told(BACK), told())).toBeUndefined();
    // It was not left after all.
    expect(after(told(BACK), told(BACK, true))).toBeUndefined();
    expect(after(told(NONE), told(BACK))).toBeUndefined();
  });

  it('is over once the user goes elsewhere, so that the next one is told again', () => {
    expect(after(told(BACK, true), told(BACK))).toBe('ends');
    expect(after(told(THERE, true), told(THERE))).toBe('ends');
    expect(after(told(THERE), told(BACK))).toBe('ends');
    expect(after(told(), told(BACK))).toBe('ends');
  });

  it('is over with the page of the pull request, and not with a new drawing of it', () => {
    const before = { branch: told(BACK), pull: pullOf('PR_1') };
    const list = { rows: [] } as never;
    expect(arrivalAfter({ kind: 'list', list }, before)).toBe('ends');
    const other = { kind: 'pull', pull: pullOf('PR_2') } as const;
    expect(arrivalAfter(other, before)).toBe('ends');
    const same = { kind: 'pull', pull: pullOf('PR_1') } as const;
    expect(arrivalAfter(same, before)).toBeUndefined();
    const sending = { kind: 'sending', isOn: true } as const;
    expect(arrivalAfter(sending, before)).toBeUndefined();
  });
});
