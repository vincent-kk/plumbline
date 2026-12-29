// filid:contract AC-graph-view-pressing
import { describe, expect, it } from 'vitest';
import type { Operations } from '@plumbline/core/features/graph/actions';
import { operatingFixture } from './helpers/operating';

const REFUSED = {
  kind: 'refused',
  reason: 'way-not-chosen',
  text: '',
} as const;

describe('a pull or a push', () => {
  it.each<[string, Partial<Operations['pull']['facts']>]>([
    ['brings what is new', { ahead: 0, behind: 3 }],
    ['finds out what is new, with commits of its own', { ahead: 2, behind: 0 }],
    [
      'joins both sides as a setting says',
      { ahead: 1, behind: 1, needsWay: false, settings: { rebase: 'true' } },
    ],
  ])('of the bar is run at once when it %s', (_, facts) => {
    const { answer, asked, last, press } = operatingFixture();
    press('pull');
    answer('pull', facts);
    expect(asked).toEqual([]);
    expect(last()).toMatchObject({ kind: 'run', preview: 10, choice: {} });
  });

  it('of the bar is sent at once to where the branch goes', () => {
    const { answer, asked, last, press } = operatingFixture();
    press('push-branch');
    answer('push-branch');
    expect(asked).toEqual([]);
    expect(last()).toMatchObject({ kind: 'run', preview: 10, choice: {} });
  });

  it.each([
    ['is new there', { to: { remote: 'o', name: 'side' } }],
    ['would go elsewhere by git itself', { isGitsPlace: false }],
    ['lacks commits of the remote', { behind: 1 }],
  ])('of the bar is asked about when the branch %s', (_, facts) => {
    const { answer, asked, last, press } = operatingFixture();
    press('push-branch');
    answer('push-branch', facts);
    expect([asked.length, last()?.kind]).toEqual([1, 'preview']);
  });

  it('of the bar is asked about when the remote has the branch no more, and says that it makes it again', () => {
    const { answer, asked, last, press } = operatingFixture();
    press('push-branch');
    answer('push-branch', {}, { isGoneThere: true });
    expect([asked.length, last()?.kind]).toEqual([1, 'preview']);
    press('push-branch');
    answer('push-branch', { behind: 1 }, { isGoneThere: true });
    // There is nothing to force there.
    expect(asked[1]?.question).toMatchObject({ options: [], isHard: false });
    expect(asked[1]?.question.changes).toEqual([
      expect.stringContaining('This makes it there again'),
    ]);
  });

  it('of the bar is asked about when both sides have commits and no setting joins them, or a text is not saved', () => {
    const { answer, asked, last, press } = operatingFixture();
    press('pull');
    answer('pull', { ahead: 1, behind: 1 });
    expect([asked.length, last()?.kind]).toEqual([1, 'preview']);
    press('pull');
    answer('pull', { ahead: 0, behind: 1 }, { unsaved: ['a'] });
    expect([asked.length, last()?.kind]).toEqual([2, 'preview']);
    expect(asked[1]?.question.changes.at(-1)).toContain('Not saved');
  });

  it('of a menu is always asked about', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('push-branch');
    answer('push-branch');
    start('pull');
    answer('pull', { ahead: 0, behind: 1 });
    expect([asked.length, last()?.kind]).toEqual([2, 'preview']);
  });

  it('asks how to join both sides once the fetch brought commits, by what is there then', () => {
    const { answer, asked, end, last, outcomes, press } = operatingFixture();
    press('pull');
    answer('pull', { ahead: 2, behind: 0 });
    end('pull', REFUSED);
    expect(outcomes).toEqual([]);
    expect(last()).toMatchObject({ kind: 'preview', operation: 'pull' });
    answer('pull', { ahead: 2, behind: 5 });
    expect(asked[0]?.question.changes[0]).toContain('5 commits');
    asked[0]?.agree(['Merge both']);
    expect(last()).toMatchObject({ kind: 'run', choice: { way: 'merge' } });
    // What is refused after an answer is told.
    end('pull', REFUSED);
    expect(outcomes).toHaveLength(1);
  });

  it('asks nothing over what the user does by then, and nothing late', () => {
    const { answer, asked, end, operations, outcomes, press, start } =
      operatingFixture();
    const pull = () => {
      press('pull');
      answer('pull', { ahead: 2, behind: 0 });
    };
    pull();
    start('create-branch');
    end('pull', REFUSED, 10);
    expect([asked.length, outcomes.length]).toEqual([1, 1]);
    asked[0]?.cancel();
    pull();
    start('cherry-pick');
    end('pull', REFUSED, 30);
    expect(outcomes).toHaveLength(2);
    operations.reset();
    pull();
    end('pull', REFUSED, undefined, {}, true);
    expect([asked.length, outcomes.length]).toEqual([1, 3]);
  });

  it('knows whether one runs, so that its button does nothing by then', () => {
    const { answer, end, operations, press } = operatingFixture();
    press('push-branch');
    expect(operations.isRunning('push-branch')).toBe(false);
    answer('push-branch');
    expect(operations.isRunning('push-branch')).toBe(true);
    end('push-branch', {
      kind: 'cancelled',
      finished: [],
      text: '',
      isForced: false,
    });
    expect(operations.isRunning('push-branch')).toBe(false);
  });

  it('is told when it was refused for another reason', () => {
    const { answer, end, last, outcomes, press } = operatingFixture();
    press('pull');
    answer('pull', { ahead: 2, behind: 0 });
    end('pull', { ...REFUSED, reason: 'busy' });
    expect([outcomes.length, last()?.kind]).toEqual([1, 'run']);
  });
});
