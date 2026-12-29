// filid:contract AC-graph-view-remote-switch
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { realPage } from './helpers/realPage';
import { remoteTopic } from './helpers/remoteTopic';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const FOLLOWED =
  'You have this branch already. It follows “o/topic”Pull after the switchSwitchCancel';

describe('a press on a branch of a remote', () => {
  let made: ReturnType<typeof remoteTopic>;
  let page: Awaited<ReturnType<typeof realPage>>;
  beforeEach(() => {
    made = remoteTopic();
    made.theyCommit();
    made.git('fetch', '-q', 'o');
  });
  afterEach(() => {
    page.close();
    made.mine.dispose();
  });
  const open = async () => {
    page = await realPage(made.mine);
  };

  it('asks for a name when no branch here has it, also when one follows it by another name', async () => {
    made.git('branch', '-m', 'topic', 'other');
    await open();
    await page.switchTo('o/topic');
    expect(page.title()).toBe('Switch to “o/topic”');
    expect(page.field()?.value).toBe('topic');
    await page.answer('Switch');
    expect(made.current()).toBe('topic');
    expect(page.ran).toEqual(['track-branch']);
  });

  it('asks once about the branch that follows it, with the pull chosen', async () => {
    await open();
    await page.switchTo('o/topic');
    expect(page.title()).toBe('Switch to “topic”');
    expect(page.asked()).toBe(`Switch to “topic”${FOLLOWED}`);
    expect(page.optionOf('Pull after the switch').checked).toBe(true);
    await page.answer('Cancel');
    expect([made.current(), page.ran]).toEqual(['main', []]);
  });

  it('knows the branch also while the filters hide it', async () => {
    await open();
    const filters = { hidesInactive: false, hidesLocal: true };
    await page.say('filter', {
      filters: { ...filters, hidesRemote: false, inactiveDays: 90 },
    });
    await page.settle();
    await page.switchTo('o/topic');
    expect(page.title()).toBe('Switch to “topic”');
    await page.answer('Switch');
    expect(made.current()).toBe('topic');
    expect(made.mine.head()).toBe(made.idOf('o/topic'));
  });

  it('pulls at once when the branch is checked out', async () => {
    made.git('checkout', '-q', 'topic');
    await open();
    await page.switchTo('o/topic');
    expect([page.asked(), page.ran]).toEqual([undefined, ['pull']]);
    expect(made.mine.head()).toBe(made.idOf('o/topic'));
  });

  it('pulls into no other branch when that one is checked out no more', async () => {
    made.git('checkout', '-q', 'topic');
    await open();
    // The page has not heard of it yet.
    made.git('checkout', '-q', 'main');
    await page.switchTo('o/topic');
    expect([page.asked(), page.ran]).toEqual([undefined, []]);
    expect(page.notes()).toEqual([
      expect.stringContaining('The repository changed meanwhile'),
    ]);
  });

  it.each([
    ['follows “main”, not “o/topic”', ['branch', '-q', '-u', 'main', 'topic']],
    ['does not follow “o/topic”', ['branch', '--unset-upstream', 'topic']],
  ])(
    'offers no pull into a branch that %s, but the switch or a new name',
    async (told, command) => {
      const before = made.idOf('topic');
      made.git(...command);
      await open();
      await page.switchTo('o/topic');
      expect(page.title()).toBe('Switch to “topic”');
      expect(page.asked()).toContain(told);
      expect(page.asked()).not.toContain('Pull after');
      await page.choose('another name');
      expect(page.title()).toBe('Switch to “o/topic”');
      expect(page.asked()).toContain(told);
      expect(page.field()?.value).toBe('');
      await page.choose('the branch you have');
      await page.answer('Switch');
      expect([made.current(), made.mine.head()]).toEqual(['topic', before]);
      expect(page.ran).toEqual(['switch-branch']);
    },
  );

  it('makes a branch of another name beside the one that does not follow it', async () => {
    made.git('branch', '--unset-upstream', 'topic');
    await open();
    await page.switchTo('o/topic');
    await page.choose('another name');
    const field = page.field();
    if (!field) {
      throw new Error('there is no field');
    }
    field.value = 'mine';
    await page.answer('Switch');
    expect([made.current(), page.ran]).toEqual(['mine', ['track-branch']]);
    const upstream = ['rev-parse', '--abbrev-ref', 'mine@{u}'];
    expect(made.mine.text(upstream)).toBe('o/topic');
  });

  /** Asks for another name, and begins to write it. */
  const writeName = async () => {
    made.git('branch', '--unset-upstream', 'topic');
    await open();
    await page.switchTo('o/topic');
    await page.choose('another name');
    const [field, dialog] = [page.field(), page.dialog()];
    if (!field || !dialog) {
      throw new Error('no name is asked for');
    }
    field.value = 'mine';
    const have = page.optionOf('the branch you have');
    have.checked = true;
    return { dialog, field, have, other: page.optionOf('another name') };
  };

  it('holds everything but `Cancel` while another way is read, whose late answer asks nothing then', async () => {
    const { dialog, field, have, other } = await writeName();
    have.change();
    const [run, cancel] = [page.button('Switch'), page.button('Cancel')];
    expect([field.readOnly, run.disabled]).toEqual([true, true]);
    for (const radio of [have, other]) {
      expect(radio.getAttribute('aria-disabled')).toBe('true');
      expect(dialog.isHeld('click', radio)).toBe(true);
      expect(dialog.isHeld('keydown', radio, 'ArrowDown')).toBe(true);
    }
    dialog.isHeld('keydown', field, 'Enter');
    expect(page.title()).toBe('Switch to “o/topic”');
    expect(dialog.isHeld('click', cancel)).toBe(false);
    await page.answer('Cancel');
    expect([page.asked(), page.ran]).toEqual([undefined, []]);
  });

  it('stays in the way it speaks of when the other one is refused, with the reason and what was written', async () => {
    const { field, have, other } = await writeName();
    made.git('merge', '-q', '--no-ff', '--no-commit', 'topic');
    have.change();
    await page.settle();
    expect(page.title()).toBe('Switch to “o/topic”');
    expect([have.checked, other.checked]).toEqual([false, true]);
    expect(page.asked()).toContain('git is in the middle of another operation');
    expect(page.field()).toBe(field);
    expect([field.value, field.readOnly]).toEqual(['mine', false]);
    expect(page.button('Switch').disabled).toBe(false);
    made.git('merge', '--abort');
    await page.choose('the branch you have');
    expect(page.title()).toBe('Switch to “topic”');
  });

  it('has only a new name for one that is checked out and does not follow it', async () => {
    made.git('checkout', '-q', 'topic');
    made.git('branch', '--unset-upstream');
    await open();
    await page.switchTo('o/topic');
    expect(page.asked()).toContain('You are on “topic”');
    expect(page.asked()).toContain('does not follow “o/topic”');
    expect(page.asked()).not.toContain('the branch you have');
    expect(page.field()?.value).toBe('');
  });

  it('says at once that another worktree has the branch, and has only a new name', async () => {
    const other = made.mine.sibling('other');
    made.git('worktree', 'add', '-q', other, 'topic');
    await open();
    await page.switchTo('o/topic');
    expect(page.title()).toBe('Switch to “o/topic”');
    expect(page.asked()).toContain('“topic” is checked out in');
    expect(page.asked()).not.toContain('the branch you have');
    expect(page.field()?.value).toBe('');
  });
});
