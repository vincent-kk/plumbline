import type {
  Answer,
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { HostAnswer } from '#vscode/features/graph/host';
import { OPERATION_NAMES } from '../../constants/operationNames';
import type { NameOf } from '../../types/nameOf';
import type { Outcome, OutcomeButton } from '../../types/outcome';
import { quoted } from '../words/quoted';
import { copyButtons } from './copyButtons';
import { doneTexts, type Told } from './doneTexts';
import { finishedTold } from './outcomes/finishedTold';
import { refusedTold } from './outcomes/refusedTold';
import { counted } from '../words/counted';
import { headName } from '../words/headName';
import { listed } from './utils/listed';
import { putAwayTold } from './utils/putAwayTold';

/** A run that ended, with all that is needed to tell of it. */
export interface Ended<N extends OperationName> {
  readonly operation: N;
  readonly input: Operations[N]['input'];
  /** Those of the preview it was started with. */
  readonly facts: Operations[N]['facts'];
  readonly answer: HostAnswer<N>;
  /** It ended while no page showed the repository, or that was hidden. */
  readonly isLate?: true;
}

/** What only a terminal can answer. */
const ASKS: Readonly<
  Record<Extract<Answer, { readonly kind: 'needs-input' }>['why'], string>
> = {
  'sign-in': 'The remote asks for a sign-in, which only a terminal can answer',
  'unknown-host': 'The host is new, and only a terminal can confirm it',
  setting: 'A setting of yours asks for a terminal',
};

const FETCH_BUTTON: OutcomeButton = {
  label: 'Fetch',
  act: { kind: 'operation', operation: 'fetch' },
};

/** What a terminal has to do, when the command could be written for the shell of the user. */
const terminalTold = (command: string | undefined, when: string) =>
  command === undefined
    ? { facts: [], buttons: [] }
    : {
        facts: [`${when}: ${command}`],
        buttons: [
          { label: 'Open Terminal', act: { kind: 'open-terminal' } } as const,
        ],
      };

/**
 * Tells how an operation ended, from the message alone, since the page can have been made anew since it
 * began. Whatever the answer has is told: every id by which something is found
 * again, what was done before it stopped, and the reason.
 */
export function outcomeOf<N extends OperationName>(
  { answer, facts, input, isLate, operation }: Ended<N>,
  nameOf: NameOf,
): Outcome {
  const steps = 'finished' in answer ? answer.finished : [];
  const before = finishedTold(nameOf)[operation](
    ...([steps, input, facts] as const),
  );
  const name = before?.rest ?? OPERATION_NAMES[operation];
  const told = (done: Operations[N]['done']) =>
    doneTexts(nameOf)[operation](done, input, facts);
  /**
   * Adds what every kind of end can have.
   * @param first - What was done before it, unless `own` says that already.
   */
  const outcome = (
    tone: Outcome['tone'],
    own: Told,
    first: Told | undefined,
  ): Outcome => {
    const parts = [...(first ? [first] : []), own];
    const found = parts.flatMap((part) => part.found ?? []);
    const ids = [...new Set(found.map(({ id }) => id))];
    const isWell = tone === 'done' && !parts.some(({ isNews }) => isNews);
    // Where a pull began is seen in the graph, and it takes nothing away.
    const isPulled = operation === 'pull' && answer.kind === 'done';
    const said = ('text' in answer && answer.text) || own.said;
    const start = isLate ? 'While you were away: ' : '';
    const done = first ? `${first.text}. ` : '';
    return {
      ...{ tone: isWell ? 'done' : tone === 'done' ? 'attention' : tone },
      ...{ text: start + done + own.text, found },
      facts: [
        ...parts.flatMap((part) => part.facts ?? []),
        ...found.map(({ line }) => line),
      ],
      buttons: isWell
        ? []
        : [...parts.flatMap((part) => part.buttons ?? []), ...copyButtons(ids)],
      ...(said && { said }),
      isTold: !isWell || (ids.length > 0 && !isPulled),
    };
  };
  switch (answer.kind) {
    case 'done': {
      const done = told(answer.done);
      const isHookFailed = answer.text !== undefined;
      return outcome(
        isHookFailed ? 'attention' : 'done',
        isHookFailed
          ? { ...done, text: `${done.text}, but git ended with an error` }
          : done,
        undefined,
      );
    }
    case 'stopped': {
      const { at, files, stash } = answer;
      const { head } = facts;
      const count = counted(files.length, 'file');
      const text =
        stash !== undefined
          ? `${name} ended, and your own changes are in a stash`
          : at === 'stash'
            ? `The stash does not fit in ${count}, so it is kept`
            : files.length > 0
              ? `The ${at} stopped at a conflict in ${count}`
              : `The ${at} stopped before its end. Continue when you are ready, or abort`;
      const own: Told = {
        text,
        facts:
          files.length > 0 ? [`In conflict: ${listed(files.map(quoted))}`] : [],
        found:
          stash === undefined
            ? []
            : [
                { id: stash, line: `The stash with them is ${nameOf(stash)}` },
                ...(head.kind === 'unborn'
                  ? []
                  : [
                      {
                        id: head.commit,
                        line: `${headName(head)} was at ${nameOf(head.commit)}`,
                      },
                    ]),
              ],
      };
      return outcome('attention', own, before);
    }
    case 'needs-input':
      return outcome(
        'attention',
        {
          text: ASKS[answer.why],
          ...terminalTold(answer.command, 'In a terminal'),
        },
        before,
      );
    case 'refused': {
      const names = (answer.files ?? []).map(quoted);
      return outcome(
        'attention',
        {
          text: refusedTold(answer, operation, nameOf),
          facts: names.length > 0 ? [listed(names)] : [],
        },
        before,
      );
    }
    case 'unknown':
      return outcome(
        'attention',
        {
          text: `${name} ended, but the repository could not be read afterwards, so nobody knows what it did. Please check the repository`,
        },
        before,
      );
    case 'failed':
      if (answer.remoteMoved) {
        const text =
          'The branch on the remote changed since the last fetch, so it stays there. Fetch first';
        const moved = outcome(
          'attention',
          { text, buttons: [FETCH_BUTTON] },
          before,
        );
        return { ...moved, isSaidInLog: true };
      }
      return outcome(
        'failed',
        {
          text: `${name} failed`,
          facts:
            answer.notStaged === undefined
              ? []
              : [
                  `${counted(answer.notStaged, 'file has', 'files have')} changes that are not staged`,
                ],
          found: putAwayTold(
            'putAway' in facts ? facts.putAway : undefined,
            nameOf,
          ),
        },
        before,
      );
    case 'cancelled': {
      const how = answer.isForced ? 'was stopped by force' : 'was cancelled';
      const { locks } = answer;
      if (locks !== undefined) {
        const { facts: typed, buttons } = terminalTold(
          locks.command,
          'In a terminal, once no other git is at work here',
        );
        const isOne = locks.files.length === 1;
        return outcome(
          'attention',
          {
            text: `${name} ${how}, and git left ${isOne ? 'a lock that keeps' : 'locks that keep'} others from changing the repository`,
            facts: [`Left: ${listed(locks.files.map(quoted))}`, ...typed],
            buttons: [
              ...(answer.mayHaveReachedRemote ? [FETCH_BUTTON] : []),
              ...buttons,
            ],
          },
          before,
        );
      }
      return outcome(
        'done',
        {
          text: answer.mayHaveReachedRemote
            ? `${name} ${how}. It may have arrived all the same; a fetch tells`
            : `${name} ${how}`,
          ...(answer.mayHaveReachedRemote && {
            buttons: [FETCH_BUTTON],
            isNews: true,
          }),
        },
        before,
      );
    }
  }
}
