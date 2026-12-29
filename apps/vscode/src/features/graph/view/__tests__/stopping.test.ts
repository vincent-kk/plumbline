// filid:contract AC-graph-view-stopping
import { describe, expect, it } from 'vitest';
import { outcomeOf } from '../lib/operations/outcomeOf';
import { STOP_QUESTION } from '../lib/operations/stopQuestion';
import { FACT_CASES, idAt, nameOf } from './helpers/facts';

it('is asked before a step is stopped by force, and has a rebase aborted', () => {
  expect(STOP_QUESTION).toMatchObject({
    changes: [
      'git may be left in the middle of it. If that is a rebase, abort it afterwards',
    ],
    isHard: true,
  });
});

describe('an end of what git was in the middle of', () => {
  const UNFINISHED = { finished: [], text: '' };

  it('says where it stopped again, and that nothing failed', () => {
    const { facts, input } = FACT_CASES.continue;
    const { text, tone } = outcomeOf(
      {
        ...{ operation: 'continue', input, facts },
        answer: { ...UNFINISHED, kind: 'stopped', at: 'rebase', files: [] },
      },
      nameOf,
    );
    expect([text, tone]).toEqual([
      'The rebase stopped before its end. Continue when you are ready, or abort',
      'attention',
    ]);
  });

  it('gives what git had put away, whether the abort was done or failed', () => {
    const { facts, input } = FACT_CASES.abort;
    const putAway = idAt(7);
    for (const answer of [
      { kind: 'done', done: {} },
      { ...UNFINISHED, kind: 'failed' },
    ] as const) {
      const told = outcomeOf(
        {
          ...{ operation: 'abort', input, answer },
          facts: { ...facts, putAway },
        },
        nameOf,
      );
      expect(told.facts).toContain(
        `git had put your changes away as ${nameOf(putAway)}`,
      );
      expect(told.found).toMatchObject([{ id: putAway }]);
      expect(told.isTold).toBe(true);
    }
  });
});
