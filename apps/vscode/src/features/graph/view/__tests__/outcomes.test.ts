// filid:contract AC-graph-view-outcomes
import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import { describe, expect, it } from 'vitest';
import { outcomeOf, type Ended } from '../lib/operations/outcomeOf';
import { END_CASES } from './helpers/ends';
import { FACT_CASES, idAt, kept, nameOf } from './helpers/facts';

const tell = <N extends OperationName>(
  operation: N,
  answer: Ended<N>['answer'],
  more: Partial<Omit<Ended<N>, 'operation' | 'answer'>> = {},
) => {
  const { facts, input } = FACT_CASES[operation];
  return outcomeOf({ operation, input, facts, answer, ...more }, nameOf);
};
const UNFINISHED = { finished: [], text: 'said by git' };
/** The ids that are given for finding something again. */
const copied = ({ found }: ReturnType<typeof tell>) =>
  found.map(({ id }) => id);

describe('what is told after an operation', () => {
  it('says what was done', () => {
    const outcome = tell('switch-branch', { kind: 'done', done: {} });
    expect(outcome.text).toMatch(/^Switched to .side.$/);
    expect(outcome).toMatchObject({ tone: 'done', isTold: false });
  });

  it('gives the branch that is gone although the remote kept it', () => {
    const kinds = ['failed', 'cancelled', 'needs-input'] as const;
    const told = kinds.map((kind) =>
      tell('delete-branch', { ...END_CASES[kind].answer, finished: ['local'] }),
    );
    told.forEach((outcome) => {
      expect(outcome.text).toMatch(/^Deleted .side. here\. /);
      expect(copied(outcome)).toEqual([idAt(2)]);
    });
    expect(told[0]?.text).toContain('Deleting it on the remote failed');
    const pull = {
      ...END_CASES.failed.answer,
      finished: ['remote', 'prepare'] as const,
    };
    expect(tell('pull', pull).text).toBe(
      'Fetched what is new. Joining it failed',
    );
  });

  it('says that the remote has the branch no more, and removes its name only by a button', () => {
    const { facts } = FACT_CASES.pull;
    const name = '1.0.0/new-walls';
    const gone = { ref: `refs/remotes/o/${name}`, commit: idAt(4) };
    const at = { before: idAt(1), after: idAt(1) };
    const pulled = (done: object, from = name) =>
      tell(
        'pull',
        { kind: 'done', done: { ...at, ...done } },
        { facts: { ...facts, from: kept('o', from, idAt(4)) } },
      );
    const { buttons, isTold, text, tone } = pulled({ gone });
    expect([text, tone, isTold]).toEqual([
      `“${name}” is no longer on “o”, so there is nothing to pull`,
      ...['attention', true],
    ]);
    const act = { kind: 'operation', operation: 'forget-remote-branch' };
    expect(buttons).toEqual([
      { label: `Remove o/${name} Here`, act: { ...act, ...gone } },
    ]);
    const long = { ...gone, ref: `refs/remotes/o/${'x'.repeat(70)}` };
    expect(pulled({ gone: long }).buttons).toMatchObject([
      { label: 'Remove It Here' },
    ]);
    // The text has its name there, and the button removes the one here.
    const other = { ...gone, ref: 'refs/remotes/mirror/step' };
    const both = pulled({ gone: other });
    expect(both.text).toContain(name);
    expect(both.buttons).toMatchObject([{ label: 'Remove mirror/step Here' }]);
    // git removed it already, by a setting of the user.
    expect(pulled({ gone: { ref: gone.ref } }).buttons).toEqual([]);
  });

  it('does not say that a stash was dropped when it was another one', () => {
    const { input } = FACT_CASES['drop-stash'];
    const dropped = (removed: string) =>
      tell('drop-stash', { kind: 'done', done: { removed } });
    expect(dropped(input.stash).text).toMatch(/^Dropped .WIP.$/);
    const other = dropped(idAt(7));
    expect(other.text).toMatch(/^Dropped a stash, but not .WIP.$/);
    expect(copied(other)).toEqual([idAt(7)]);
  });

  it('does not say that a commit was made where HEAD did not move', () => {
    const done = { before: idAt(1), after: idAt(1) };
    expect(tell('merge', { kind: 'done', done }).text).toMatch(
      /^git merged .side. and made no commit\. The changes are in the files$/,
    );
    expect(tell('pull', { kind: 'done', done }).text).toMatch(
      /^Fetched; .main. is where it was$/,
    );
  });

  it('gives the commit of a HEAD on no branch that a new branch left behind', () => {
    const { facts, input } = FACT_CASES['create-branch'];
    const head = { kind: 'detached', commit: idAt(5) } as const;
    const made = (isSwitched: boolean, commit: string) =>
      copied(
        outcomeOf(
          {
            operation: 'create-branch',
            ...{ facts: { ...facts, head }, input: { ...input, commit } },
            answer: { kind: 'done', done: isSwitched ? { isSwitched } : {} },
          },
          nameOf,
        ),
      );
    expect(made(true, idAt(2))).toEqual([idAt(5)]);
    expect(made(false, idAt(2))).toEqual([]);
    expect(made(true, idAt(5))).toEqual([]);
  });

  it('says that a switch was done although git ended with an error, and what it said', () => {
    const outcome = tell('switch-branch', {
      ...{ kind: 'done', done: {}, text: 'a hook failed' },
    });
    expect(outcome).toMatchObject({ tone: 'attention', said: 'a hook failed' });
    expect(outcome.text).toMatch(
      /^Switched to .side., but git ended with an error$/,
    );
  });

  it('tells a conflict from a stash that did not fit any more', () => {
    const stopped = { ...UNFINISHED, kind: 'stopped', files: ['a'] } as const;
    const conflict = tell('merge', { ...stopped, at: 'merge' });
    expect(conflict.text).toBe('The merge stopped at a conflict in 1 file');
    const more = { at: 'stash', stash: idAt(3) } as const;
    const stash = tell('switch-branch', { ...stopped, ...more });
    expect(stash.text).toMatch(
      /^Switch ended, and your own changes are in a stash$/,
    );
    expect(copied(stash)).toContain(idAt(3));
  });

  it('says neither done nor failed when nobody knows', () => {
    const { text, tone } = tell('merge', { kind: 'unknown' });
    expect(tone).toBe('attention');
    expect(text).toMatch(/^Merge ended, .*nobody knows what it did.*check/);
    expect(text).not.toMatch(/Merged|failed/);
  });

  it('is no failure when the user ended it, and says when the remote may have it', () => {
    const { answer } = END_CASES.cancelled;
    const cancelled = tell('push-branch', answer);
    expect(cancelled).toMatchObject({
      tone: 'done',
      text: 'Push was cancelled',
    });
    const reached = { ...answer, mayHaveReachedRemote: true } as const;
    const labels = tell('push-branch', reached).buttons.map(
      ({ label }) => label,
    );
    expect(labels).toEqual(['Fetch']);
  });

  it('names a lock that the stop left, with what removes it', () => {
    const { answer } = END_CASES.cancelled;
    const locks = { files: ['/r/.git/index.lock'], command: 'rm x' };
    const told = tell('merge', { ...answer, isForced: true, locks });
    expect(told).toMatchObject({
      tone: 'attention',
      text: 'Merge was stopped by force, and git left a lock that keeps others from changing the repository',
      facts: [
        'Left: “/r/.git/index.lock”',
        'In a terminal, once no other git is at work here: rm x',
      ],
      isTold: true,
    });
    expect(told.buttons.map(({ label }) => label)).toEqual(['Open Terminal']);
    const { files } = locks;
    const without = tell('merge', { ...answer, locks: { files } });
    expect(without.facts).toEqual(['Left: “/r/.git/index.lock”']);
    expect(without.buttons).toEqual([]);
  });

  it('names the operation without the branch that its menu names', () => {
    const { answer } = END_CASES.failed;
    const names = ['merge', 'rebase', 'reset'] as const;
    expect(names.map((name) => tell(name, answer).text)).toEqual([
      ...['Merge failed', 'Rebase failed', 'Reset failed'],
    ]);
  });

  it('says that it ended while nobody saw it', () => {
    const answer = { kind: 'done', done: {} } as const;
    const { text } = tell('switch-branch', answer, { isLate: true });
    expect(text).toMatch(/^While you were away: Switched to/);
  });

  it('has a pull that something overtook done again', () => {
    const refused = { kind: 'refused', reason: 'changed' } as const;
    expect(tell('pull', refused).text).toBe(
      'The repository changed meanwhile, as by a fetch elsewhere. Pull again',
    );
    expect(tell('merge', refused).text).toMatch(/Look again/);
  });

  it('says whether commits were joined or moved', () => {
    const done = { before: idAt(1), after: idAt(2), dropped: [] };
    const outcome = tell('rewrite', { kind: 'done', done });
    expect(outcome.text).toBe('Squashed the commits');
    const plan = { groups: [{ commits: [idAt(2)] }, { commits: [idAt(1)] }] };
    const moved: Operations['rewrite']['input'] = { plan };
    const { text } = tell('rewrite', { kind: 'done', done }, { input: moved });
    expect(text).toBe('Moved the commits');
  });
});
