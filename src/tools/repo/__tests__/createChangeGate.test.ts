// filid:contract AC-repo-change-gate
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOTH, gateFixture, NONE } from './helpers/gateFixture';

const LINKED = 'r/worktrees/w';

describe('a gate for changes', () => {
  let made: ReturnType<typeof gateFixture>;
  /** Three who listen, once their first look is over. */
  let watching: ReturnType<typeof made.listen>[];
  beforeEach(async () => {
    vi.useFakeTimers();
    made = gateFixture();
    watching = ['r', LINKED, 'other'].map((name) => made.listen(name));
    expect(await made.settle()).toEqual([]);
    made.looks.length = 0;
  });
  afterEach(() => {
    made.dispose();
    vi.useRealTimers();
  });

  describe('for files that decide', () => {
    it('tells of the files that are others, whatever the event was of', async () => {
      const { event, settle, write } = made;
      write('r', { refs: '2', shallow: '2' });
      event('r', 'HEAD');
      expect(await settle()).toEqual([
        ['r', { ...NONE, refs: true, shallow: true }],
      ]);
    });

    it('tells nothing for events that come late or twice', async () => {
      const { event, settle, write } = made;
      write('r', { head: '2' });
      event('r', 'HEAD');
      expect(await settle()).toEqual([['r', { ...NONE, head: true }]]);
      event('r', 'HEAD');
      event('r', null);
      expect(await settle()).toEqual([]);
    });

    it('tells by the events what could not be read, and after a look that failed', async () => {
      const { event, settle, slow, write } = made;
      write('r', { refs: undefined });
      event('r', 'HEAD');
      expect(await settle()).toEqual([]);
      event('r', 'refs/heads/main');
      expect(await settle()).toEqual([['r', { ...NONE, refs: true }]]);
      // It can be read again, and nobody knows what it was meanwhile.
      write('r', { refs: '1' });
      watching[0]?.check();
      expect(await settle()).toEqual([['r', { ...NONE, refs: true }]]);
      slow.isBroken = true;
      event('r', 'shallow');
      // Of what all worktrees share.
      expect(await settle()).toEqual([
        ['r', { ...NONE, shallow: true }],
        [LINKED, { ...NONE, shallow: true }],
      ]);
      slow.isBroken = false;
      event('r', 'shallow');
      expect(await settle()).toEqual([]);
    });

    it('looks at all again with the next event after a look that could not read a file or failed', async () => {
      const { event, settle, slow, write } = made;
      write('r', { refs: undefined });
      watching[0]?.check();
      expect(await settle()).toEqual([]);
      write('r', { refs: '2' });
      // The index alone would have only itself looked at.
      event('r', 'index');
      expect(await settle()).toEqual([['r', { ...NONE, refs: true }]]);
      slow.isBroken = true;
      write('r', { head: '2' });
      watching[0]?.check();
      expect(await settle()).toEqual([]);
      slow.isBroken = false;
      event('r', 'index');
      expect(await settle()).toEqual([['r', { ...NONE, head: true }]]);
    });

    it('tells nothing to a listener that left while the others were told', async () => {
      const { event, folderOf, gate, listen, settle, worktree, write } = made;
      const [on, onIndex] = [vi.fn(), vi.fn()];
      const leaving = [
        // This one leaves by itself, between its change and its index.
        gate.watch(
          worktree('r'),
          () => leaving.forEach((one) => one.dispose()),
          onIndex,
        ),
        gate.watch(worktree('r'), on, onIndex),
      ];
      listen('r', 'last');
      write('r', { head: '2', index: '2' });
      fs.writeFileSync(`${folderOf('r')}/index`, '');
      event('r', 'HEAD');
      const told = await settle();
      expect(told.filter(([name]) => name === 'last')).toHaveLength(2);
      expect([on, onIndex].map((one) => one.mock.calls)).toEqual([[], []]);
    });

    it('finds what no event told of when a listener wants to be sure', async () => {
      const { settle, write } = made;
      write(LINKED, { grafts: '2', index: '2' });
      expect(await settle()).toEqual([]);
      watching[0]?.check();
      expect(await settle()).toEqual([
        [LINKED, { ...NONE, grafts: true }],
        [LINKED, 'index'],
      ]);
    });

    it('tells who begins to listen of what changed before the files were known', async () => {
      const { event, listen, settle, write } = made;
      watching[2]?.dispose();
      listen('other');
      // The first look finds these, so that no later one would.
      write('other', { refs: '2' });
      event('other', 'refs/heads/main');
      expect(await settle()).toEqual([['other', { ...NONE, refs: true }]]);
      event('other', 'refs/heads/main');
      expect(await settle()).toEqual([]);
      const again = listen('r/worktrees/x');
      expect(await settle()).toEqual([
        ['r/worktrees/x', { ...BOTH, shallow: true, grafts: true, gone: true }],
      ]);
      again.dispose();
      // Without an event, by the time of the files.
      write('r', { newest: Date.now() + 1000 });
      watching[0]?.dispose();
      listen('r', 'late');
      expect(await settle()).toEqual([
        ['late', { ...BOTH, shallow: true, grafts: true }],
        ['late', 'index'],
      ]);
    });

    it('hides no change that comes while it looks', async () => {
      const { event, heard, looks, settle, slow, write } = made;
      const { promise, resolve } = Promise.withResolvers<void>();
      slow.until = promise;
      write('r', { head: '2' });
      event('r', 'HEAD');
      await vi.advanceTimersByTimeAsync(60);
      expect(looks).toHaveLength(1);
      // Too late for that look, which has seen the files.
      write('r', { refs: '2' });
      event('r', 'refs/heads/main');
      expect(heard).toEqual([]);
      slow.until = Promise.resolve();
      resolve();
      expect(await settle()).toEqual([
        ['r', { ...NONE, head: true }],
        ['r', { ...NONE, refs: true }],
      ]);
    });

    it('looks at the index alone when nothing else was heard of', async () => {
      const { event, folderOf, heard, looks, settle } = made;
      fs.writeFileSync(`${folderOf('r')}/index`, '');
      event('r', 'index');
      // This file is a real one, and how long it takes to look at it is up to the disk.
      await vi.waitFor(() => expect(heard).toEqual([['r', 'index']]));
      event('r', 'index');
      await vi.advanceTimersByTimeAsync(120);
      fs.writeFileSync(`${folderOf('r')}/index`, 'more');
      event('r', 'index');
      // Of the event between them nothing is told.
      await vi.waitFor(() => expect(heard).toHaveLength(2));
      expect(await settle()).toHaveLength(2);
      expect(looks).toEqual([]);
    });

    it('tells the others although one of them fails', async () => {
      const { event, failures, gate, listen, settle, worktree, write } = made;
      const wrong = new Error('broken view');
      gate.watch(worktree('r'), () => {
        throw wrong;
      });
      listen('r', 'last');
      write('r', { refs: '2' });
      event('r', 'packed-refs');
      expect((await settle()).map(([name]) => name)).toEqual(['r', 'last']);
      expect(failures).toEqual([wrong]);
    });

    it('tells once of a folder that is gone, and hears of a new one of its name', async () => {
      const { event, folderOf, listen, log, settle } = made;
      fs.rmSync(folderOf('other'), { recursive: true });
      event('other', 'other');
      const all = { ...BOTH, shallow: true, grafts: true, gone: true };
      expect(await settle()).toEqual([['other', all]]);
      expect(log).toContain('close other');
      fs.mkdirSync(folderOf('other'));
      const again = listen('other', 'new');
      await settle();
      const opened = () => log.filter((one) => one === 'open other');
      expect(opened()).toHaveLength(2);
      // Also when it goes while nobody listens.
      again.dispose();
      fs.rmSync(folderOf('other'), { recursive: true });
      event('other', 'other');
      await settle();
      fs.mkdirSync(folderOf('other'));
      listen('other');
      expect(opened()).toHaveLength(3);
    });
  });

  describe('with one watch for each repository', () => {
    it('opens none for another worktree or listener, and closes none while somebody listens', async () => {
      const { event, listen, log, settle, write } = made;
      listen('r', 'second');
      expect(log).toEqual(['open r', 'open other']);
      watching[0]?.dispose();
      watching[1]?.dispose();
      write('r', { refs: '2' });
      event('r', 'refs/heads/main');
      expect(await settle()).toEqual([['second', { ...NONE, refs: true }]]);
      expect(log).toHaveLength(2);
    });

    it('is told to all who listen to a worktree, and once each', async () => {
      const { event, listen, looks, settle, write } = made;
      listen('r', 'second');
      write('r', { head: '2' });
      write(LINKED, { refs: '2' });
      event('r', 'HEAD');
      expect(await settle()).toEqual([
        ['r', { ...NONE, head: true }],
        ['second', { ...NONE, head: true }],
        [LINKED, { ...NONE, refs: true }],
      ]);
      // Everything that is shared is read once.
      expect(looks.at(-1)).toEqual(['r', LINKED]);
    });

    it('stays open for half a minute after the last one left, and closes at once with the gate', async () => {
      const { gate, listen, log } = made;
      watching[2]?.dispose();
      await vi.advanceTimersByTimeAsync(29_000);
      const again = listen('other');
      await vi.advanceTimersByTimeAsync(60_000);
      expect(log).toEqual(['open r', 'open other']);
      again.dispose();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(log.slice(2)).toEqual(['close other']);
      watching[0]?.dispose();
      watching[1]?.dispose();
      gate.dispose();
      expect(log.slice(3)).toEqual(['close r']);
      // Nothing keeps the process alive after that.
      expect(vi.getTimerCount()).toBe(0);
    });

    it('tells nothing any more once it was closed, also of a look that runs', async () => {
      const { event, gate, looks, settle, slow, write } = made;
      const { promise, resolve } = Promise.withResolvers<void>();
      slow.until = promise;
      write('r', { head: '2' });
      event('r', 'HEAD');
      await vi.advanceTimersByTimeAsync(60);
      expect(looks).toHaveLength(1);
      gate.dispose();
      resolve();
      expect(await settle()).toEqual([]);
    });

    it('does nothing at the end of an operation that ends after it', async () => {
      const { gate, hold, looks } = made;
      const release = hold('r');
      gate.dispose();
      await release(true);
      expect([looks, vi.getTimerCount()]).toEqual([[], 0]);
    });

    it('looks for what was lost after a watch was opened or closed, once for all', async () => {
      made.dispose();
      made = gateFixture();
      const { heard, listen, looks, write } = made;
      listen('r');
      await vi.advanceTimersByTimeAsync(4_000);
      looks.length = 0;
      const ofR = () => looks.flat().filter((name) => name === 'r').length;
      listen('other');
      await vi.advanceTimersByTimeAsync(2_000);
      const third = listen('third');
      write('r', { refs: '2' });
      // Three seconds after the last one.
      await vi.advanceTimersByTimeAsync(2_900);
      expect(ofR()).toBe(0);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(ofR()).toBe(1);
      // Not for a listener that opens nothing, and also when one is closed.
      listen('r').dispose();
      third.dispose();
      await vi.advanceTimersByTimeAsync(32_000);
      expect(ofR()).toBe(1);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(ofR()).toBe(2);
      expect(heard).toContainEqual(['r', { ...NONE, refs: true }]);
    });
  });

  describe('that is held', () => {
    it('tells of all at the end, each listener once, and then nothing of what comes late', async () => {
      const { event, heard, hold, settle, write } = made;
      const release = hold('r');
      write('r', { head: '2', shallow: '2', index: '2' });
      ['HEAD', 'shallow', 'index'].forEach((file) => event('r', file));
      write('other', { refs: '2' });
      event('other', 'refs/heads/main');
      // Another repository goes on.
      expect(await settle()).toEqual([['other', { ...NONE, refs: true }]]);
      // The clock stands still here, so this would never end if it waited for the next look.
      await release(true);
      expect(heard.splice(0)).toEqual([
        ['r', { ...BOTH, shallow: true }],
        ['r', 'index'],
        // Nothing of it is another one, as by a stash.
        [LINKED, BOTH],
      ]);
      for (const wait of [0, 300]) {
        await vi.advanceTimersByTimeAsync(wait);
        ['HEAD', 'shallow', 'index'].forEach((file) => event('r', file));
        expect(await settle()).toEqual([]);
      }
    });

    it('tells of what was changed in a terminal right after it', async () => {
      const { event, hold, settle, write } = made;
      await hold('r')(true);
      made.heard.length = 0;
      write('r', { refs: '2' });
      event('r', 'refs/heads/main');
      expect(await settle()).toEqual([['r', { ...NONE, refs: true }]]);
    });

    it('tells only what is another one when nothing was done', async () => {
      const { heard, hold, write } = made;
      await hold('r')(false);
      expect(heard).toEqual([]);
      const release = hold('r');
      write(LINKED, { head: '2' });
      await release(false);
      // No event has come yet.
      expect(heard).toEqual([[LINKED, { ...NONE, head: true }]]);
    });

    it('tells nothing of a look that began before', async () => {
      const { event, heard, hold, looks, settle, slow, write } = made;
      const { promise, resolve } = Promise.withResolvers<void>();
      slow.until = promise;
      write('r', { head: '2', refs: undefined });
      event('r', 'refs/heads/main');
      await vi.advanceTimersByTimeAsync(60);
      expect(looks).toHaveLength(1);
      const release = hold('r');
      resolve();
      expect(await settle()).toEqual([]);
      slow.until = Promise.resolve();
      await release(false);
      // What the event told of is not forgotten.
      expect(heard).toEqual([['r', { ...NONE, head: true, refs: true }]]);
    });

    it('tells once, after the last hold, when one operation is made of several', async () => {
      const { heard, hold, settle } = made;
      const whole = hold('r');
      await hold('r')(true);
      await hold('r')(false);
      expect(await settle()).toEqual([]);
      // Nothing more was done by it, but something was done within it.
      await whole(false);
      expect(heard.splice(0)).toEqual([
        ['r', BOTH],
        [LINKED, BOTH],
      ]);
      await hold('r')(false);
      expect(await settle()).toEqual([]);
    });

    it('does not wait for the end of a hold that began meanwhile, which tells of both', async () => {
      const { heard, hold, settle } = made;
      const ending = hold('r')(true);
      // Such as a fetch from a remote that does not answer.
      const release = hold('r');
      await ending;
      expect(await settle()).toEqual([]);
      await release(false);
      expect(heard).toEqual([
        ['r', BOTH],
        [LINKED, BOTH],
      ]);
    });

    it('forgets who left meanwhile', async () => {
      const { heard, hold } = made;
      const release = hold('r');
      watching[0]?.dispose();
      await release(true);
      expect(heard).toEqual([[LINKED, BOTH]]);
    });

    it('is nothing to a repository that nobody listens to', async () => {
      const { hold, log, settle } = made;
      await hold('third')(true);
      expect(await settle()).toEqual([]);
      expect(log).toEqual(['open r', 'open other']);
    });
  });
});
