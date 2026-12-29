// filid:contract AC-graph-host-remote-work
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OperationName } from '@plumbline/core/features/graph/actions';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import type { PageChoices, PageInputs } from '../types/pageInput';
import { pageFixture } from './helpers/pageFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const REF = 'refs/remotes/origin/topic';

describe('a press that talks to a remote', () => {
  let mine: TestRepository;
  let server: TestRepository;
  let page: Awaited<ReturnType<typeof pageFixture>>;
  let refs: ReturnType<typeof page.last<'refs'>>;
  beforeEach(async () => {
    mine = TestRepository.create();
    const address = mine.sibling('server.git');
    mine.run(['init', '-q', '--bare', '-b', 'main', address]);
    server = mine.adopt('server.git');
    mine.run(['remote', 'add', 'origin', address]);
    mine.write('a.txt', '1');
    mine.commit('One');
    mine.run(['push', '-q', '-u', 'origin', 'main']);
    mine.run(['checkout', '-q', '-b', 'topic']);
    mine.write('a.txt', '2');
    mine.commit('Two');
    mine.run(['push', '-q', '-u', 'origin', 'topic']);
    mine.run(['reset', '-q', '--hard', 'HEAD~1']);
    page = await pageFixture([mine]);
    refs = undefined;
  });
  afterEach(() => {
    page.graph.close();
    mine.dispose();
  });

  /** Asks and agrees, and gives how it ended, or why it was not begun. */
  const press = async <N extends OperationName>(
    operation: N,
    input: PageInputs[N],
    choice: PageChoices[N] = Object.assign({}),
  ) => {
    standing();
    page.said.length = 0;
    await page.say('preview', { operation, input });
    const told = page.last('preview');
    if (told === undefined || !('preview' in told)) {
      return told && 'refusal' in told
        ? told.refusal.reason
        : page.last('refused')?.reason;
    }
    const { preview } = told;
    await page.say('run', { operation, preview, choice });
    await vi.waitFor(() => expect(page.last('run-ended')).toBeDefined());
    await page.host.quiet();
    return page.last('run-ended')?.answer;
  };
  /** What the page was told last of the branch and what it follows, which it is told again only when it is another. */
  const standing = () => {
    refs = page.last('refs') ?? refs;
    return { distance: refs?.distance, goneUpstream: refs?.goneUpstream };
  };
  const behind = { distance: { ahead: 0, behind: 1 }, goneUpstream: undefined };
  const gone = { distance: undefined, goneUpstream: REF };
  const lose = () => server.run(['update-ref', '-d', 'refs/heads/topic']);
  const theirs = () =>
    mine.text(['rev-parse', '-q', '--verify', REF], { allowFail: true });

  /** Lets the graph fall behind: no watch tells of this. */
  const goOn = () => {
    mine.write('b.txt', 'mine');
    mine.commit('Mine');
  };

  it.each(['pull', 'fetch'] as const)(
    'counts nothing any more once a %s found that the remote lost the branch',
    async (operation) => {
      expect(standing()).toEqual(behind);
      lose();
      expect(await page.say('refresh')).toBe('done');
      // Reading again asks no remote.
      expect(standing()).toEqual(behind);
      await press(operation, {});
      expect(standing()).toEqual(gone);
      await page.say('refresh');
      page.host.change({ refs: true });
      await page.host.quiet();
      expect(standing()).toEqual(gone);
      expect(theirs()).toMatch(/^[0-9a-f]{40}$/);
      // A page made anew hears it too.
      page.said.length = 0;
      await page.ready();
      expect(standing()).toEqual(gone);
    },
  );

  it('is told before a push that the remote lost the branch, checked out or not, until it is there again', async () => {
    const isGone = async () => {
      page.said.length = 0;
      const input = { ref: 'refs/heads/topic' };
      await page.say('preview', { operation: 'push-branch', input });
      const told = page.last('preview');
      return told && 'facts' in told ? told.isGoneThere : 'no facts';
    };
    lose();
    expect(await isGone()).toBeUndefined();
    await press('fetch', {});
    expect(await isGone()).toBe(true);
    mine.run(['checkout', '-q', 'main']);
    page.host.change({ head: true });
    await page.host.quiet();
    expect(await isGone()).toBe(true);
    await press('push-branch', { ref: 'refs/heads/topic' });
    expect(await isGone()).toBeUndefined();
  });

  it('forgets it as soon as the name is elsewhere, and when the remote has it again', async () => {
    const old = theirs();
    lose();
    await press('pull', {});
    expect(standing()).toEqual(gone);
    mine.write('a.txt', '3');
    const other = mine.commit('Three');
    mine.run(['push', '-q', 'origin', 'topic']);
    page.host.change({ refs: true });
    await page.host.quiet();
    expect(standing()).toEqual({
      ...{ distance: { ahead: 0, behind: 0 }, goneUpstream: undefined },
    });
    // Back at the first place it is not taken for lost by what was known once.
    mine.run(['update-ref', REF, old]);
    page.host.change({ refs: true });
    await page.host.quiet();
    expect(standing().goneUpstream).toBeUndefined();
    expect(other).not.toBe(old);

    lose();
    await press('fetch', {});
    expect(standing()).toEqual(gone);
    server.run(['update-ref', 'refs/heads/topic', old]);
    await press('fetch', {});
    expect(standing().goneUpstream).toBeUndefined();
    lose();
    await press('fetch', {});
    server.run(['update-ref', 'refs/heads/topic', old]);
    await press('pull', {}, { way: 'merge' });
    expect(standing().goneUpstream).toBeUndefined();
  });

  it.each<[string, () => void, object, object]>([
    [
      'stops at a conflict',
      () => {
        mine.write('a.txt', 'mine');
        mine.commit('Mine');
      },
      { way: 'merge' },
      { kind: 'stopped' },
    ],
    [
      'cannot join it',
      () => mine.write('a.txt', 'not committed'),
      {},
      { kind: 'failed' },
    ],
    [
      'has to be told how to join it',
      goOn,
      {},
      { kind: 'refused', reason: 'way-not-chosen' },
    ],
  ])(
    'forgets it also when a pull that brings the branch again %s',
    async (_, prepare, choice, end) => {
      const old = theirs();
      lose();
      await press('fetch', {});
      expect(standing()).toEqual(gone);
      server.run(['update-ref', 'refs/heads/topic', old]);
      prepare();
      expect(await press('pull', {}, choice)).toMatchObject(end);
      expect(standing().goneUpstream).toBeUndefined();
    },
  );

  it('forgets it once a push brought the branch back, also with the same commit', async () => {
    const input = { ref: 'refs/heads/topic' };
    mine.run(['reset', '-q', '--hard', REF]);
    page.host.change({ refs: true });
    await page.host.quiet();
    lose();
    await press('fetch', {});
    expect(standing()).toEqual(gone);
    const lost = theirs();
    expect(await press('push-branch', input)).toMatchObject({ kind: 'done' });
    const even = { distance: { ahead: 0, behind: 0 }, goneUpstream: undefined };
    expect([standing(), theirs()]).toEqual([even, lost]);
    goOn();
    page.host.change({ refs: true });
    await page.host.quiet();
    expect(standing().distance).toEqual({ ahead: 1, behind: 0 });
    // The button of an older note does nothing by then.
    const forget = { ref: REF, commit: lost };
    expect(await press('forget-remote-branch', forget)).toBe('not-shown');
  });

  it('takes no name that came back for lost after it was removed here', async () => {
    const commit = theirs();
    lose();
    await press('pull', {});
    // Another branch is checked out by then, so that nothing asks for the name.
    mine.run(['checkout', '-q', 'main']);
    page.host.change({ head: true });
    await page.host.quiet();
    await press('forget-remote-branch', { ref: REF, commit });
    mine.run(['push', '-q', 'origin', `${commit}:refs/heads/topic`]);
    expect(theirs()).toBe(commit);
    mine.run(['checkout', '-q', 'topic']);
    page.host.change({ head: true, refs: true });
    await page.host.quiet();
    expect(standing()).toEqual(behind);
  });

  it('forgets it once the branch was deleted on the remote along with the local one', async () => {
    const lost = theirs();
    const deleteBoth = async () => {
      await press('fetch', {});
      mine.run(['checkout', '-q', 'main']);
      page.host.change({ head: true, refs: true });
      await page.host.quiet();
      const input = { ref: 'refs/heads/topic' };
      expect(
        await press('delete-branch', input, { alsoOnRemote: true }),
      ).toMatchObject({ kind: 'done', done: { removedOnRemote: lost } });
      expect(theirs()).toBe('');
      mine.run(['checkout', '-q', '-b', 'topic', lost]);
      page.host.change({ head: true, refs: true });
      await page.host.quiet();
    };
    const even = { distance: { ahead: 0, behind: 0 }, goneUpstream: undefined };
    lose();
    await deleteBoth();
    // Made again at the same commit, and followed from the first push on.
    const input = { ref: 'refs/heads/topic', remote: 'origin' };
    const choice = { setsUpstream: true };
    expect(await press('push-branch', input, choice)).toMatchObject({
      kind: 'done',
    });
    expect([standing(), theirs()]).toEqual([even, lost]);

    lose();
    await deleteBoth();
    // Somebody else brings it back, and a terminal fetches it.
    server.run(['update-ref', 'refs/heads/topic', lost]);
    mine.run(['fetch', '-q', 'origin']);
    mine.run(['branch', '-q', '-u', 'origin/topic']);
    page.host.change({ refs: true });
    await page.host.quiet();
    expect([standing(), theirs()]).toEqual([even, lost]);
  });

  it('removes the name here only by its own press, also while remote branches are hidden', async () => {
    const commit = theirs();
    lose();
    await press('pull', {});
    expect(theirs()).toBe(commit);
    const filters = {
      ...{ hidesInactive: false, hidesLocal: false, hidesRemote: true },
      inactiveDays: 90,
    };
    await page.say('filter', { filters });
    expect(page.last('refs')?.refs.remoteBranches).toEqual([]);
    const input = { ref: REF, commit };
    expect(await press('forget-remote-branch', input)).toEqual({
      ...{ kind: 'done', done: { removed: commit } },
    });
    expect([theirs(), standing()]).toEqual([
      '',
      { distance: undefined, goneUpstream: undefined },
    ]);
    // What nobody found gone cannot be removed so.
    expect(await press('forget-remote-branch', input)).toBe('not-shown');
  });

  const ahead = { distance: { ahead: 1, behind: 1 }, goneUpstream: undefined };

  it.each<[string, OperationName, () => void, unknown]>([
    [
      'fails',
      'fetch',
      () => fs.renameSync(server.root, mine.sibling('away.git')),
      { kind: 'failed' },
    ],
    [
      'needs a terminal',
      'pull',
      () => mine.run(['config', 'pull.rebase', 'interactive']),
      { kind: 'needs-input' },
    ],
    ['has to be chosen', 'pull', () => undefined, { kind: 'refused' }],
    [
      'was refused before it began',
      'fetch',
      () => mine.run(['config', '--unset', 'remote.origin.url']),
      'no-remote',
    ],
  ])(
    'has the graph read again when it %s',
    async (_, operation, prepare, end) => {
      goOn();
      prepare();
      expect(standing()).toEqual(behind);
      const answer = await press(operation, {});
      expect(answer).toEqual(
        typeof end === 'string' ? end : expect.objectContaining(end),
      );
      expect(standing()).toEqual(ahead);
    },
  );

  it('has the graph read again when a push was refused by the remote, or overtaken', async () => {
    goOn();
    const input = { ref: 'refs/heads/topic' };
    expect(await press('push-branch', input)).toMatchObject({ kind: 'failed' });
    expect(standing()).toEqual(ahead);
    page.said.length = 0;
    await page.say('preview', { operation: 'push-branch', input });
    const told = page.last('preview');
    const preview = told && 'preview' in told ? told.preview : 0;
    mine.write('c.txt', 'mine');
    mine.commit('More');
    await page.say('run', { operation: 'push-branch', preview, choice: {} });
    await vi.waitFor(() => expect(page.last('run-ended')).toBeDefined());
    await page.host.quiet();
    expect(page.last('run-ended')?.answer).toMatchObject({ kind: 'refused' });
    expect(standing().distance).toEqual({ ahead: 2, behind: 1 });
  });
});
