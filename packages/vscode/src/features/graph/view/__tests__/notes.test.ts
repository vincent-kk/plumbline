// filid:contract AC-graph-view-notes
import type { OperationName } from '@plumbline/core/features/graph/actions';
import { describe, expect, it } from 'vitest';
import { noteOf } from '../lib/operations/noteOf';
import { outcomeOf, type Ended } from '../lib/operations/outcomeOf';
import type { Outcome } from '../types/outcome';
import { END_CASES } from './helpers/ends';
import { FACT_CASES, idAt, nameOf } from './helpers/facts';

const end = <N extends OperationName>(
  operation: N,
  answer: Ended<N>['answer'],
) => {
  const { facts, input } = FACT_CASES[operation];
  return outcomeOf({ operation, input, facts, answer }, nameOf);
};

describe('an end that is told', () => {
  it('is a failure, and one that took something away', () => {
    expect(end('fetch', END_CASES.failed.answer).isTold).toBe(true);
    const done = { before: idAt(1), after: idAt(2) };
    expect(end('merge', { kind: 'done', done }).isTold).toBe(true);
    const text = 'a hook failed';
    const hook = end('switch-branch', { kind: 'done', done: {}, text });
    expect(hook.isTold).toBe(true);
  });

  it('is none that the graph or the bar shows', () => {
    const done = { before: idAt(1), after: idAt(2) };
    const moved = end('pull', { kind: 'done', done });
    expect([moved.isTold, moved.found.length]).toEqual([false, 1]);
    expect(end('fetch', { kind: 'done', done: {} }).isTold).toBe(false);
    expect(end('switch-branch', { kind: 'done', done: {} }).isTold).toBe(false);
    expect(end('push-branch', END_CASES.cancelled.answer).isTold).toBe(false);
  });

  it('asks for attention only where something is left to do or went another way', () => {
    const overwritten = {
      ...({ address: 'o', ref: 'refs/heads/main' } as const),
      result: 'overwritten',
      before: idAt(3),
    } as const;
    const [before, after, removed] = [idAt(1), idAt(2), idAt(7)];
    const { answer } = END_CASES.cancelled;
    const tones = [
      end('push-branch', { kind: 'done', done: { pushed: [overwritten] } }),
      end('merge', { kind: 'done', done: { before, after: before } }),
      end('abort', { kind: 'done', done: { before, after, said: 'moved' } }),
      end('drop-stash', { kind: 'done', done: { removed } }),
      end('apply-stash', { kind: 'done', done: { removed } }),
      end('branch-from-stash', { kind: 'done', done: { removed } }),
      end('push-branch', { ...answer, mayHaveReachedRemote: true }),
    ].map(({ tone }) => tone);
    expect(new Set(tones)).toEqual(new Set(['attention']));
    const { stash } = FACT_CASES['drop-stash'].input;
    const well = [
      end('merge', { kind: 'done', done: { before, after } }),
      end('reset', { kind: 'done', done: { before, after } }),
      end('rewrite', { kind: 'done', done: { before, after, dropped: [] } }),
      end('delete-branch', { kind: 'done', done: { removed } }),
      end('drop-stash', { kind: 'done', done: { removed: stash } }),
      end('push-branch', answer),
    ];
    expect(well.map(({ buttons, tone }) => [tone, buttons])).toEqual(
      well.map(() => ['done', []]),
    );
  });

  it('is a push that wrote over commits, and no other push that went well', () => {
    const [address, ref] = ['o', 'refs/heads/main'];
    const pushed = (one: { before?: string }) => {
      const result = one.before ? 'overwritten' : 'updated';
      const done = { pushed: [{ address, ref, result, ...one }] } as const;
      return end('push-branch', { kind: 'done', done }).isTold;
    };
    expect(pushed({})).toBe(false);
    expect(pushed({ before: idAt(3) })).toBe(true);
  });

  it('is a merge that made no commit, which looks like one that failed', () => {
    const done = { before: idAt(1), after: idAt(1) };
    expect(end('merge', { kind: 'done', done }).isTold).toBe(true);
    expect(end('pull', { kind: 'done', done }).isTold).toBe(false);
  });
});

describe('a note of an end', () => {
  const OUTCOME: Outcome = {
    ...{ tone: 'failed', text: 'Push failed', facts: ['2 files'] },
    ...{ buttons: [], found: [], isTold: true },
  };
  it('has all in one text when that is short, and the words of git by themselves', () => {
    const said = 'error: no\n';
    expect(noteOf({ ...OUTCOME, said }, 4)).toEqual({
      ...{
        tone: 'failed',
        buttons: [],
        output: 'Push failed\n2 files\nerror: no',
      },
      text: 'Push failed. 2 files. error: no',
    });
    expect(noteOf(OUTCOME, 4)).not.toHaveProperty('output');
  });

  it('keeps the words of git whole when they are long, and the facts in sight', () => {
    const said = 'remote: no\n'.repeat(100);
    const { output, text } = noteOf({ ...OUTCOME, said }, 4);
    expect(text).toBe('Push failed. 2 files');
    expect(output).toBe(`Push failed\n2 files\n${said.trim()}`);
  });

  it('has facts that are too long in the log alone', () => {
    const facts = ['x'.repeat(500)];
    const { output, text } = noteOf({ ...OUTCOME, facts }, 4);
    expect([text, output]).toEqual(['Push failed', `Push failed\n${facts}`]);
  });

  it('names the run that a terminal is opened for', () => {
    const { answer } = END_CASES['needs-input'];
    const told = end('push-branch', { ...answer, command: 'git push' });
    expect(noteOf(told, 4).buttons).toEqual([
      { label: 'Open Terminal', act: { kind: 'open-terminal', run: 4 } },
    ]);
  });

  it('copies many ids by one button', () => {
    const others = [3, 4].map((n) => ({
      ...{ ref: `refs/heads/b${n}`, before: idAt(n), after: idAt(9) },
    }));
    const done = { before: idAt(1), after: idAt(2), others };
    const failed = { kind: 'done', done, text: 'a hook failed' } as const;
    const { buttons } = noteOf(end('rebase', failed), 4);
    const text = [idAt(1), idAt(3), idAt(4)].join('\n');
    expect(buttons).toEqual([
      { label: 'Copy IDs', act: { kind: 'copy', text } },
    ]);
  });

  it('is one short line for what went well, and has the whole ids in the log', () => {
    const removed = idAt(5);
    const deleted = end('delete-branch', { kind: 'done', done: { removed } });
    expect(noteOf(deleted, 4)).toEqual({
      ...{ tone: 'done', buttons: [] },
      text: `Deleted “side” (was ${removed.slice(0, 7)})`,
      output: `Deleted “side”\n“side” was at ${nameOf(removed)}: ${removed}`,
    });
    const both = { removed, removedOnRemote: idAt(6) };
    const { text } = noteOf(
      end('delete-branch', { kind: 'done', done: both }),
      4,
    );
    const [here, there] = [removed, idAt(6)].map((id) => id.slice(0, 7));
    expect(text).toBe(
      `Deleted “side”, also on the remote (was ${here}, ${there})`,
    );
    const others = [3, 4].map((n) => ({
      ...{ ref: `refs/heads/b${n}`, before: idAt(n), after: idAt(9) },
    }));
    const done = { before: idAt(1), after: idAt(2), others };
    expect(noteOf(end('rebase', { kind: 'done', done }), 4).text).toMatch(
      /\(was [0-9a-f]{7} and 2 more\)$/,
    );
    const long = { ...deleted, text: `Deleted “${'x'.repeat(200)}”` };
    expect(noteOf(long, 4).text).toMatch(/^Deleted “x{90}… \(was /);
  });
});
