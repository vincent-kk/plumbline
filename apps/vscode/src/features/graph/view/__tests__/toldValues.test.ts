// filid:contract AC-graph-view-told
import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { PageChoices } from '#vscode/features/graph/host';
import { describe, expect, it } from 'vitest';
import { REFUSALS } from '../constants/refusals';
import { CONFIRMATIONS } from '../lib/operations/confirmations';
import { outcomeOf } from '../lib/operations/outcomeOf';
import { DONE_CASES, END_CASES } from './helpers/ends';
import { FACT_CASES, nameOf } from './helpers/facts';
import { leavesOf, SILENT_LEAVES } from './helpers/leaves';

const isName = (name: string): name is OperationName => name in FACT_CASES;
const NAMES = Object.keys(FACT_CASES).filter(isName);
const isSilent = (value: unknown) =>
  typeof value === 'object' && value !== null && 'silent' in value;

const used = new Set<string>();
/** Whether a reason is given for a part, by the end of its path. */
const isLeafSilent = (path: string) => {
  const reason = Object.keys(SILENT_LEAVES).find(
    (one) => path === one || path.endsWith(`.${one}`),
  );
  if (reason !== undefined) {
    used.add(reason);
  }
  return reason !== undefined;
};
/** Names the values, and the parts of them, that change nothing of what is told without a reason. */
const unheard = (
  name: string,
  others: object,
  base: string,
  toldWith: (part: object) => string,
): string[] =>
  Object.entries(others).flatMap(([key, value]) => {
    if (isSilent(value)) {
      return [];
    }
    const whole = toldWith({ [key]: value });
    const parts = leavesOf(value, [key])
      .filter(({ path }) => path !== key)
      .filter((one) => toldWith({ [key]: one.value }) === whole)
      .map(({ path }) => path)
      .filter((path) => !isLeafSilent(`${name}.${path}`));
    return whole === base ? [key, ...parts] : parts;
  });
const unheardFacts = <N extends OperationName>(operation: N) => {
  const { asked, facts, input, others, ...rest } = FACT_CASES[operation];
  const choice: PageChoices[N] = rest.choice ?? Object.assign({});
  const told = (part: object) =>
    JSON.stringify(
      CONFIRMATIONS[operation]({
        ...{ asked, input, facts: { ...facts, ...part } },
        ...{ choice, nameOf },
      }),
    );
  return unheard(operation, others, told({}), told);
};
const unheardDone = <N extends OperationName>(operation: N) => {
  const { facts, input } = FACT_CASES[operation];
  const { done, others } = DONE_CASES[operation];
  const told = (part: object) => {
    const answer = { kind: 'done', done: { ...done, ...part } } as const;
    return JSON.stringify(
      outcomeOf({ operation, input, facts, answer }, nameOf),
    );
  };
  return unheard(operation, others, told({}), told);
};

const unheardEnds = () => {
  const { facts, input } = FACT_CASES['delete-branch'];
  return Object.values(END_CASES).map(({ answer, others }) => {
    const told = (part: object) => {
      const other = { ...answer, ...part };
      const ended = { operation: 'delete-branch', input, facts } as const;
      return JSON.stringify(outcomeOf({ ...ended, answer: other }, nameOf));
    };
    return [answer.kind, unheard(answer.kind, others, told({}), told)] as const;
  });
};

describe('what the host tells', () => {
  it('is said in the question, every fact of every operation', () => {
    const missing = NAMES.map((name) => [name, unheardFacts(name)]);
    expect(missing.filter(([, keys]) => keys?.length)).toEqual([]);
  });

  it('is said in the outcome, all that every operation gives', () => {
    const missing = NAMES.map((name) => [name, unheardDone(name)]);
    expect(missing.filter(([, keys]) => keys?.length)).toEqual([]);
  });

  it('is said in the outcome, every value of every kind of answer', () => {
    expect(unheardEnds().filter(([, keys]) => keys?.length)).toEqual([]);
  });

  it('has no reason for silence that nothing needs', () => {
    NAMES.forEach((name) => [unheardFacts(name), unheardDone(name)]);
    unheardEnds();
    expect(Object.keys(SILENT_LEAVES).filter((one) => !used.has(one))).toEqual(
      [],
    );
  });

  it('names every commit by its title too, in questions and outcomes', () => {
    // An id is alone only on the button that copies it.
    const bare = (told: object) =>
      JSON.stringify(told)
        .replace(/"(?:text|commit|label)":"(?:Copy )?[0-9a-f]{7,40}"/g, '')
        .match(/\b(?=[0-9a-f]*\d)[0-9a-f]{7}\b(?! .Title of)/g) ?? [];
    const found = NAMES.flatMap((operation) => [
      ...bare(questionOf(operation)),
      ...bare(outcomeWith(operation)),
    ]);
    expect(found).toEqual([]);
  });

  it('claims of no operation that all is as before', () => {
    const told = NAMES.flatMap((operation) =>
      [true, false].flatMap((hasOthers) => [
        questionOf(operation, hasOthers),
        outcomeWith(operation, hasOthers),
      ]),
    );
    expect(JSON.stringify(told)).not.toMatch(/Everything (?:is|will be)/);
  });

  it('gives every id of an answer whole, for finding it again', () => {
    const ids = NAMES.flatMap((operation) => {
      const { facts, input } = FACT_CASES[operation];
      const { done, others } = DONE_CASES[operation];
      // A pull that found the branch gone joined nothing, so no id is lost by it.
      const told = Object.entries(others).filter(
        ([key, one]) => !isSilent(one) && key !== 'gone',
      );
      const all = { ...done, ...Object.fromEntries(told) };
      const answer = { kind: 'done', done: all } as const;
      const { found } = tell(operation, input, facts, answer);
      const wanted = JSON.stringify(told).match(
        /(?<="before":"|"removed[A-Za-z]*",")[0-9a-f]{40}/g,
      );
      return (wanted ?? [])
        .filter((id) => !found.some((one) => one.id === id))
        .map((id) => [operation, id]);
    });
    expect(ids).toEqual([]);
  });
});

/** All that is told before an operation, with every other fact or as it usually is. */
function questionOf<N extends OperationName>(operation: N, hasOthers = true) {
  const { asked, facts, input, others, ...rest } = FACT_CASES[operation];
  const told = Object.entries(others).filter(
    ([, one]) => hasOthers && !isSilent(one),
  );
  const { changes, options, title } = CONFIRMATIONS[operation]({
    ...{ asked, input, nameOf },
    facts: { ...facts, ...Object.fromEntries(told) },
    choice: rest.choice ?? Object.assign({}),
  });
  const labels = options.map(({ label }) => [label]);
  return { changes, labels, title: [title] };
}
/** All that is told after an operation that gave everything it can, or what it usually gives. */
function outcomeWith(operation: OperationName, hasOthers = true) {
  const { facts, input } = FACT_CASES[operation];
  const { done, others } = DONE_CASES[operation];
  const told = Object.entries(others).filter(
    ([, one]) => hasOthers && !isSilent(one),
  );
  const all = { ...done, ...Object.fromEntries(told) };
  const outcome = tell(operation, input, facts, { kind: 'done', done: all });
  return { facts: outcome.facts, texts: [outcome.text] };
}

/** The outcome of an answer whose values were put together. */
function tell(
  operation: OperationName,
  input: object,
  facts: object,
  answer: object,
) {
  return outcomeOf(
    Object.assign(
      {
        operation: 'fetch',
        input: {},
        facts: FACT_CASES.fetch.facts,
        answer: { kind: 'done', done: {} },
      } as const,
      { operation, input, facts, answer },
    ),
    nameOf,
  );
}

describe('the reason of a refusal', () => {
  it('claims no more than the answer proves', () => {
    // The remote can have a default branch without commits, or a setting can keep git from asking.
    expect(REFUSALS['default-unknown']).toMatch(/A fetch usually tells$/);
  });

  it('says what to do where the user can do something', () => {
    const next = {
      'operation-in-progress': /Continue or abort it first$/,
      'detached-head': /Switch to one, or create one here, first$/,
      'unborn-head': /Make one first$/,
      'no-upstream': /Push it with “Follow it from now on” first$/,
      'no-remote': /git remote add/,
      'merge-commit': /^Only a terminal/,
      'root-commit': /^Only a terminal/,
      'not-on-branch': /Switch to a branch that has it first$/,
      'merge-in-range': /Only commits after it/,
      'history-cut': /git fetch --unshallow/,
      'would-conflict': /Choose others, or another order$/,
      'cannot-sign': /Check the key that git signs with$/,
    } as const;
    Object.entries(next).forEach(([reason, words]) =>
      expect(REFUSALS).toHaveProperty(reason, expect.stringMatching(words)),
    );
    // What it is about stands beside the reason, before what to do.
    const { facts, input } = FACT_CASES.rewrite;
    const commit = 'c'.repeat(40);
    const answer = { kind: 'refused', reason: 'would-conflict', commit };
    const { text } = tell('rewrite', input, facts, answer);
    expect(text).toBe(
      `The commits would conflict, so nothing was changed: ${nameOf(commit)}. Choose others, or another order`,
    );
  });
});
