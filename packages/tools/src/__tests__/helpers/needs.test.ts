// filid:contract AC-tools-left-out-tests
import { describe, expect, it, vi } from 'vitest';
import { ABILITIES, hasAbility, type AbilityName } from './abilities';
import { leaveOut } from './leaveOut';
import { needs } from './needs';
import { platform } from './system';

const isInSandbox = process.env.SANDBOX_RUNTIME === '1';
/** What may be missing. A probe that breaks would else leave out tests that can run, and nobody would see it. */
const MAY_LACK: Readonly<Record<string, readonly AbilityName[]>> = {
  darwin: isInSandbox ? ['terminal'] : [],
  // One who may do all is told by no mode, and a container can have no `script`.
  linux: ['modesThatRefuse', 'terminal'],
  win32: [
    ...(['symlinks', 'fileModes', 'modesThatRefuse', 'anyName'] as const),
    ...(['signals', 'processGroups', 'namedPipes'] as const),
    ...(['cutAppended', 'openFileList', 'terminal'] as const),
  ],
};

describe('a test that not every system can run', () => {
  it('runs wherever the system is known to have what it needs, on macOS always', () => {
    const names = Object.keys(ABILITIES) as AbilityName[];
    const lacking = names.filter((name) => !hasAbility(name));
    const known = MAY_LACK[platform] ?? [];
    expect(lacking.filter((name) => !known.includes(name))).toEqual([]);
    expect(needs()).toEqual({ describe, it });
  });

  it('is left out with the reason behind its name, also one of many cases', () => {
    const [one, ofCases] = [vi.fn(), vi.fn()];
    const each = vi.fn(() => ofCases);
    const skip = Object.assign(one, { each }) as unknown as typeof it.skip;
    const act = () => undefined;
    const left = leaveOut(skip, 'no door');
    left('opens', act, 5);
    left.each([1, 2])('opens %i', act);
    expect(one.mock.calls).toEqual([['opens [left out: no door]', act, 5]]);
    expect(each.mock.calls).toEqual([[[1, 2]]]);
    expect(ofCases.mock.calls).toEqual([['opens %i [left out: no door]', act]]);
  });
});
