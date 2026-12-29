// filid:contract AC-blame-view-schedule
import { describe, expect, it } from 'vitest';
import { priorityOf } from '../lib/rules/priorityOf';
import {
  createBlameScheduler,
  type BlamePriority,
} from '../lib/schedule/createBlameScheduler';

interface Deferred {
  signal: AbortSignal | undefined;
  started: boolean;
  resolve(value: string): void;
  reject(error: Error): void;
  work(signal: AbortSignal): Promise<string>;
}

function deferred(): Deferred {
  const d: Deferred = {
    signal: undefined,
    started: false,
    resolve: () => undefined,
    reject: () => undefined,
    work: (signal) => {
      d.signal = signal;
      d.started = true;
      return new Promise<string>((resolve, reject) => {
        d.resolve = resolve;
        d.reject = reject;
      });
    },
  };
  return d;
}

function setup(maxRunning: number, maxHidden: number, maxBackground = 9) {
  const piled: string[] = [];
  const scheduler = createBlameScheduler(
    { maxRunning, maxHidden, maxBackground },
    (key) => piled.push(key),
  );
  const submit = (key: string, priority: BlamePriority) => {
    const d = deferred();
    return { d, result: scheduler.run(key, priority, d.work) };
  };
  return { scheduler, piled, submit };
}

describe('the blame scheduler', () => {
  it('starts work up to the limit and holds the rest', () => {
    const { scheduler, submit } = setup(2, 9);
    const jobs = ['a', 'b', 'c'].map((key) => submit(key, 1));
    expect(jobs.map((job) => job.d.started)).toEqual([true, true, false]);
    expect(scheduler.state()).toEqual({
      running: ['a', 'b'],
      waiting: ['c'],
      piledUp: 0,
    });
  });

  it('starts waiting work by priority, then by arrival', async () => {
    const { scheduler, submit } = setup(1, 9);
    const first = submit('first', 1);
    submit('hidden', 2);
    submit('visible', 1);
    submit('active', 0);
    expect(scheduler.state().waiting).toEqual(['active', 'visible', 'hidden']);
    first.d.resolve('x');
    await first.result;
    expect(scheduler.state().running).toEqual(['active']);
  });

  it('keeps running work going when its priority drops', async () => {
    const { scheduler, submit } = setup(2, 2);
    const job = submit('a', 1);
    scheduler.setPriorities(new Map([['a', 2]]));
    expect(job.d.signal?.aborted).toBe(false);
    job.d.resolve('done');
    await expect(job.result).resolves.toBe('done');
  });

  it('replaces work of the same key and aborts the earlier', async () => {
    const { scheduler, submit } = setup(2, 9);
    const earlier = submit('a', 1);
    const later = submit('a', 1);
    expect(earlier.d.signal?.aborted).toBe(true);
    await expect(earlier.result).resolves.toBeUndefined();
    expect(scheduler.state().running).toEqual(['a']);
    later.d.resolve('late');
    await expect(later.result).resolves.toBe('late');
  });

  it('resolves cancelled work undefined and frees its slot', async () => {
    const { scheduler, submit } = setup(1, 9);
    const running = submit('a', 1);
    const waiting = submit('b', 1);
    scheduler.cancel('a');
    await expect(running.result).resolves.toBeUndefined();
    expect(waiting.d.started).toBe(true);
    scheduler.cancel('b');
    await expect(waiting.result).resolves.toBeUndefined();
    expect(scheduler.state().running).toEqual([]);
  });

  it('rule 1 cancels waiting hidden work first, the longest hidden first', async () => {
    const { scheduler, piled, submit } = setup(1, 2);
    submit('a', 2);
    const b = submit('b', 2);
    expect(piled).toEqual([]);
    submit('c', 2);
    await expect(b.result).resolves.toBeUndefined();
    expect(piled).toEqual(['b']);
    expect(scheduler.state()).toEqual({
      running: ['a'],
      waiting: ['c'],
      piledUp: 1,
    });
  });

  it('rule 1 cancels running hidden work when none waits', async () => {
    const { scheduler, piled, submit } = setup(3, 1);
    const a = submit('a', 2);
    submit('b', 2);
    await expect(a.result).resolves.toBeUndefined();
    expect(a.d.signal?.aborted).toBe(true);
    expect(piled).toEqual(['a']);
    expect(scheduler.state().piledUp).toBe(1);
  });

  it('takes no slot of work that becomes visible at the same moment', async () => {
    const { scheduler, piled, submit } = setup(2, 9);
    submit('beside', 2);
    submit('shown', 1);
    submit('active', 2);
    scheduler.setPriorities(
      new Map([
        ['active', 0],
        ['beside', 1],
        ['shown', 2],
      ]),
    );
    expect(piled).toEqual(['shown']);
    expect(scheduler.state().running).toEqual(['beside', 'active']);
  });

  it('leaves background work what it is when the editors change', () => {
    const { scheduler, submit } = setup(3, 9, 1);
    submit('first', 3);
    submit('second', 3);
    const { running, waiting } = scheduler.state();
    expect(waiting).not.toEqual([]);
    scheduler.setPriorities({ get: () => 0 });
    expect(scheduler.state()).toMatchObject({ running, waiting });
  });

  it('rule 2 gives a slot of the longest hidden running work to a visible request', async () => {
    const { scheduler, piled, submit } = setup(2, 9);
    const old = submit('old', 2);
    const fresh = submit('fresh', 2);
    const visible = submit('visible', 1);
    await expect(old.result).resolves.toBeUndefined();
    expect(piled).toEqual(['old']);
    expect(visible.d.started).toBe(true);
    expect(fresh.d.signal?.aborted).toBe(false);
    expect(scheduler.state().running).toEqual(['fresh', 'visible']);
  });

  it('rule 2 does not fire while all running work is visible', () => {
    const { scheduler, piled, submit } = setup(2, 9);
    submit('a', 1);
    submit('b', 1);
    const active = submit('c', 0);
    expect(active.d.started).toBe(false);
    expect(piled).toEqual([]);
    expect(scheduler.state().waiting).toEqual(['c']);
  });

  it('frees the slot of a rejected unit and passes the error on', async () => {
    const { submit } = setup(1, 9);
    const failing = submit('a', 1);
    const next = submit('b', 1);
    failing.d.reject(new Error('boom'));
    await expect(failing.result).rejects.toThrow('boom');
    expect(next.d.started).toBe(true);
  });

  it('maps active, visible and hidden documents to priorities 0, 1 and 2', () => {
    expect([
      priorityOf(true, true),
      priorityOf(false, true),
      priorityOf(false, false),
    ]).toEqual([0, 1, 2]);
  });

  it('starts a unit once when onPiledUp schedules more work synchronously', () => {
    const scheduler = createBlameScheduler(
      { maxRunning: 1, maxHidden: 9, maxBackground: 9 },
      () => void scheduler.run('requeue', 2, deferred().work),
    );
    void scheduler.run('a', 2, deferred().work);
    const b = deferred();
    let started = 0;
    void scheduler.run('b', 0, (signal) => {
      started += 1;
      return b.work(signal);
    });
    expect(started).toBe(1);
  });

  it('neither counts background work as piled up nor cancels it', () => {
    const { scheduler, piled, submit } = setup(4, 2);
    submit('active', 0);
    submit('hidden 1', 2);
    submit('hidden 2', 2);
    const marks = submit('marks', 3);
    expect(piled).toEqual([]);
    submit('visible', 1);
    submit('visible 2', 1);
    expect(piled).toEqual(['hidden 1', 'hidden 2']);
    expect(marks.d.signal?.aborted).toBe(false);
    expect(scheduler.state().running).toContain('marks');
  });

  it('counts the time hidden from the last time a document was hidden', async () => {
    const { scheduler, piled, submit } = setup(9, 2);
    submit('a', 2);
    submit('b', 2);
    scheduler.setPriorities(new Map([['a', 1]]));
    scheduler.setPriorities(new Map([['a', 2]]));
    submit('c', 2);
    expect(piled).toEqual(['b']);
  });

  it('leaves a slot free of background work for a document', async () => {
    const { scheduler, submit } = setup(3, 2, 2);
    const first = submit('marks 1', 3);
    submit('marks 2', 3);
    submit('marks 3', 3);
    expect(scheduler.state()).toMatchObject({
      running: ['marks 1', 'marks 2'],
      waiting: ['marks 3'],
    });
    const active = submit('active', 0);
    expect(active.d.started).toBe(true);
    first.d.resolve('done');
    await first.result;
    expect(scheduler.state().running).toEqual(['marks 2', 'marks 3', 'active']);
  });
});
