import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import { expect } from 'vitest';
import { createSpeaker } from '../../lib/model/createSpeaker';
import { createOperations } from '../../lib/operations/createOperations';
import type { Ended } from '../../lib/operations/outcomeOf';
import type { OwnChoice } from '../../types/asked';
import type { Confirmation } from '../../types/confirmation';
import type { Outcome } from '../../types/outcome';
import { FACT_CASES, idAt, nameOf } from './facts';

/** A question that was asked, with what the user can do. */
export interface Asked {
  readonly question: Confirmation;
  readonly problem?: string;
  /** Ticks these boxes and no other, writes a text when one is given, and agrees. */
  readonly agree: (labels?: readonly string[], text?: string) => void;
  readonly way: (at: number) => void;
  readonly cancel: () => void;
}

/**
 * Operations whose messages, questions and outcomes are kept. Whatever is run is checked against the last
 * question: what is sent as chosen is what was ticked there, but for what the page does itself, and nothing when there was no
 * question.
 */
export function operatingFixture() {
  const said: Record<string, unknown>[] = [];
  const asked: Asked[] = [];
  const outcomes: Outcome[] = [];
  const hints: string[] = [];
  let ticked: object = {};
  /** The commits of the graph, by their rows. */
  let rows = [1, 2, 3, 4].map(idAt);
  let graph = 1;
  const operations = createOperations({
    speaker: createSpeaker((message) => {
      said.push({ ...message });
      if ('choice' in message) {
        expect(message.choice).toEqual(ticked);
      }
    }),
    now: () => ({
      graph,
      rowOf: (id) => (rows.includes(id) ? rows.indexOf(id) : undefined),
    }),
    tell: (outcome) => outcomes.push(outcome),
    hint: (text) => hints.push(text),
    nameOf,
    ask: (question, { onAgree, onCancel, onWay, problem }) =>
      asked.push({
        question,
        ...(problem !== undefined && { problem }),
        agree: (labels = [], text) => {
          const chosen = question.options
            .filter(({ label }) => labels.includes(label))
            .map(({ choice }) => choice);
          const { pullsAfter: _, ...sent }: OwnChoice = Object.assign(
            {},
            question.chooses,
            ...chosen,
          );
          ticked = sent;
          const { field } = question;
          onAgree(chosen, field?.write(text ?? field.value));
        },
        way: (at) => {
          const to = question.ways?.[at]?.to;
          if (to !== undefined) {
            onWay?.(to, (why) => hints.push(why));
          }
        },
        cancel: () => onCancel?.(),
      }),
  });
  return {
    ...{ asked, hints, operations, outcomes, said },
    last: () => said.at(-1),
    /** The graph read again, with other commits in its rows. */
    readAgain: (...commits: readonly number[]) => {
      rows = commits.map(idAt);
      graph += 1;
    },
    /** Begins an operation of the table of facts. */
    start: <N extends OperationName>(operation: N) => {
      ticked = {};
      operations.start(operation, FACT_CASES[operation].asked);
    },
    /** Begins it by its button in the bar. */
    press: <N extends OperationName>(operation: N) => {
      ticked = {};
      operations.start(operation, FACT_CASES[operation].asked, {
        isFromBar: true,
      });
    },
    /** Answers the last preview, which has the number of its message. */
    answer: <N extends OperationName>(
      operation: N,
      more: Partial<Operations[N]['facts']> = {},
      {
        isGoneThere,
        request = said.length,
        unsaved,
      }: {
        readonly isGoneThere?: true;
        readonly unsaved?: readonly string[];
        readonly request?: number;
      } = {},
    ) => {
      const { facts, input } = FACT_CASES[operation];
      operations.takePreview({
        ...{ operation, input, request, preview: request * 10 },
        facts: { ...facts, ...more },
        ...(unsaved && { unsaved }),
        ...(isGoneThere && { isGoneThere }),
      });
    },
    /** Ends the run that was started with a preview. */
    end: <N extends OperationName>(
      operation: N,
      answer: Ended<N>['answer'],
      preview = Number(said.at(-1)?.preview),
      input: Operations[N]['input'] = FACT_CASES[operation].input,
      isLate = false,
    ) => {
      const { facts } = FACT_CASES[operation];
      const ended = {
        ...{ operation, input, facts, answer },
        ...(isLate && { isLate }),
      };
      operations.takeEnd({ ...ended, run: preview, preview });
    },
  };
}
