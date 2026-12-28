// filid:contract AC-graph-view-agreed-pull
import { describe, expect, it } from 'vitest';
import { BAR_WORDS } from '../constants/barWords';
import { REFUSALS } from '../constants/refusals';
import { idAt } from './helpers/facts';
import { operatingFixture } from './helpers/operating';

const PULLS = 'Pull after the switch';
const DONE = { kind: 'done', done: {} } as const;
const head = { kind: 'branch', name: 'side', commit: idAt(1) } as const;
const BEHIND = { ahead: 0, behind: 1, head };

describe('a pull that was agreed to with a switch', () => {
  /** Agrees to both, after a question that told of these files. */
  const switching = (unsaved: readonly string[] = []) => {
    const fixture = operatingFixture();
    const ref = 'refs/heads/side';
    const of = 'refs/remotes/o/side';
    const namesake = { of, ref, follows: of };
    fixture.operations.start(
      ...(['switch-branch', { ref, namesake }] as const),
      { choice: { pullsAfter: true } },
    );
    // What only the page needs does not go to the host.
    expect(fixture.last()?.input).toEqual({ ref });
    fixture.answer('switch-branch', {}, { unsaved });
    fixture.asked[0]?.agree([PULLS]);
    expect(fixture.last()).toMatchObject({ kind: 'run', choice: {} });
    return fixture;
  };

  it('begins once the switch was done, also when a hook failed after that', () => {
    const { end, last, outcomes } = switching();
    end('switch-branch', { ...DONE, text: 'said by a hook' });
    expect(last()).toMatchObject({ kind: 'preview', operation: 'pull' });
    expect(outcomes[0]?.isTold).toBe(true);
  });

  it('is told to be left out when the user began something else meanwhile', () => {
    const { end, hints, last, start } = switching();
    start('cherry-pick');
    end('switch-branch', DONE, 10);
    expect(hints).toEqual([BAR_WORDS.notPulled]);
    expect(last()).toMatchObject({ operation: 'cherry-pick' });
  });

  it('is left out when another branch is checked out by then', () => {
    const { answer, asked, end, hints, last } = switching();
    end('switch-branch', DONE);
    answer('pull', { ...BEHIND, head: { ...head, name: 'main' } });
    expect([asked.length, last()?.kind]).toEqual([1, 'preview']);
    expect(hints).toEqual([REFUSALS.changed]);
  });

  it('is not begun after a switch that was refused, failed or cancelled', () => {
    const left = { finished: [], text: '' };
    const answers = [
      { kind: 'refused', reason: 'changed' },
      { ...left, kind: 'failed' },
      { ...left, kind: 'cancelled', isForced: true },
    ] as const;
    answers.forEach((answer) => {
      const { end, last, outcomes } = switching();
      end('switch-branch', answer);
      expect([last()?.kind, outcomes.length]).toEqual(['run', 1]);
    });
  });

  it('asks about text that is not saved only when the question before did not tell of it', () => {
    const told = switching(['a']);
    told.end('switch-branch', DONE);
    told.answer('pull', BEHIND, { unsaved: ['a'] });
    expect([told.asked.length, told.last()?.kind]).toEqual([1, 'run']);
    const other = switching(['a']);
    other.end('switch-branch', DONE);
    other.answer('pull', BEHIND, { unsaved: ['a', 'b'] });
    expect([other.asked.length, other.last()?.kind]).toEqual([2, 'preview']);
  });
});
