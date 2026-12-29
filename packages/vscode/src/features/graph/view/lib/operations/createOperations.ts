import type {
  OperationName,
  Operations,
  Refusal,
} from '@plumbline/core/features/graph/actions';
import type { PageChoices } from '#vscode/features/graph/host';
import { BAR_WORDS } from '../../constants/barWords';
import { REFUSALS } from '../../constants/refusals';
import type {
  AskedChoices,
  AskedInputs,
  AskedOperation,
} from '../../types/asked';
import type { Confirmation, Option } from '../../types/confirmation';
import type { NameOf } from '../../types/nameOf';
import type { Outcome } from '../../types/outcome';
import type { QuestionNeeds } from '../../types/questionNeeds';
import type { Speaker } from '../../types/speaker';
import { onGraph } from '../model/onGraph';
import { quoted } from '../words/quoted';
import { CONFIRMATIONS } from './confirmations';
import { isPlain } from './isPlain';
import { NAME_QUESTIONS } from './nameQuestions';
import { outcomeOf, type Ended } from './outcomeOf';
import { listed } from './utils/listed';
import { withUnsaved } from './withUnsaved';

/** The graph that is on the screen at the moment of a message. */
export interface GraphNow {
  readonly graph: number;
  /** Gives the row of a commit as the host counts it. */
  readonly rowOf: (id: string) => number | undefined;
}

/** What the operations need from the page. */
export interface OperationNeeds {
  readonly speaker: Pick<Speaker, 'preview' | 'run'>;
  readonly now: () => GraphNow | undefined;
  readonly nameOf: NameOf;
  readonly ask: <Input, Choice>(
    question: Confirmation<Input, Choice>,
    needs: Omit<QuestionNeeds<Input, Choice>, 'limits' | 'onClose'>,
  ) => void;
  /** Tells how a run ended, and by which number its files are asked for. */
  readonly tell: (outcome: Outcome, run: number) => void;
  /** Says shortly why nothing was done. */
  readonly hint: (text: string) => void;
}

/** What was told of a preview, whichever way it ended. */
interface Told<N extends OperationName> {
  readonly operation: N;
  readonly input: Operations[N]['input'];
  readonly request: number;
  readonly preview?: number;
  readonly facts?: Operations[N]['facts'];
  /** The files whose text in an editor is not saved. */
  readonly unsaved?: readonly string[];
  /** The remote has the branch no more that a push goes to. */
  readonly isGoneThere?: true;
  readonly refusal?: Refusal;
  readonly error?: string;
}

/** An operation between the press and its end, whichever it is. */
interface Pending {
  readonly operation: OperationName;
  /** The same object through all questions and answers of one press, by which it is told from another one. */
  readonly press: object;
  /** Whether a button of the bar began it, which says what it does and offers nothing else. */
  readonly isFromBar: boolean;
  /** The branch that has to be checked out for it, by its short name; whichever is without it. */
  readonly onto?: string | undefined;
  readonly onLeft?: () => void;
}
interface Doing<N extends OperationName> extends Pending {
  readonly operation: N;
  readonly input: AskedInputs[N];
  /** What the last question had chosen when the user agreed to it; nothing before that. */
  readonly choice: AskedChoices[N];
  /** What was offered beside the name, which stays in sight in the next question. */
  readonly offered: readonly Option<AskedChoices[N]>[];
  /** The files that a question of this press has told as not saved. */
  readonly unsaved?: readonly string[];
  /** Called once when nothing comes of it. */
  readonly onLeft?: () => void;
  /** Set once the user agreed: to a name before anything was read, or to these facts. */
  readonly agreed?: 'name' | { readonly facts: string };
}
/** The name of the operation tells which kind of input and choice it has. */
const isOf = <N extends OperationName>(
  one: Pending | undefined,
  operation: N,
): one is Doing<N> => one?.operation === operation;

/** Carries operations from a press to their outcome. */
export interface Operating {
  /**
   * @param from.onLeft - Called once when nothing comes of it: the user does not agree, it is refused or cannot be read, or
   *   another one takes its place.
   * @param from.isFromBar - Whether a button of the bar began it. That is asked about only when there is something to choose.
   * @param from.choice - What its question shows as chosen at first.
   * @param from.onto - The branch that it is meant for. Nothing comes of it when another one is checked out by then.
   */
  start<N extends OperationName>(
    operation: N,
    input: AskedInputs[N],
    from?: {
      readonly onLeft?: () => void;
      readonly isFromBar?: boolean;
      readonly choice?: AskedChoices[N] | undefined;
      readonly onto?: string;
    },
  ): void;
  takePreview<N extends OperationName>(told: Told<N>): void;
  /** @param preview - The number of the one that the run was started with. */
  takeEnd<N extends OperationName>(
    ended: Ended<N> & { readonly run: number; readonly preview: number },
  ): void;
  /** Whether one of these runs now. */
  isRunning(operation: OperationName): boolean;
  /**
   * Forgets what waits for the answer to a message that was refused.
   * @param why - Said in the question that waits for it; nothing is said without one.
   */
  drop(request: number, why: string): void;
  /** Forgets everything, as for another repository. */
  reset(): void;
}

/** Has the question whose other way was taken go on, with the reason. */
type Stay = (why: string) => void;

/** Those that name a commit by its id alone, since it is no row that the user picked. */
const BY_ID: readonly OperationName[] = [
  'undo-rewrite',
  'forget-remote-branch',
];

/** The ends of a run after which all is as it was. */
const LEFT: readonly Ended<OperationName>['answer']['kind'][] = [
  ...(['refused', 'failed', 'cancelled'] as const),
];

/** Leaves out what the page itself does afterwards. */
const forHost = <N extends OperationName>(
  choice: AskedChoices[N],
): PageChoices[N] => {
  const sent = { ...choice };
  Reflect.deleteProperty(sent, 'pullsAfter');
  return sent;
};
const joined = <Choice>(choices: readonly Choice[]): Choice =>
  Object.assign({}, ...choices);
const keyOf = (value: unknown) => JSON.stringify(value);
const isIn = (part: object, whole: object) =>
  keyOf({ ...whole, ...part }) === keyOf(whole);
/**
 * Puts what was offered before into a question and turns on what was chosen. One that is
 * needed is never turned on: it was chosen for what another question told.
 */
const withChosen = <Input, Choice extends object>(
  question: Confirmation<Input, Choice>,
  offered: readonly Option<Choice>[],
  chosen: object,
): Confirmation<Input, Choice> => {
  const own = question.options.map(({ choice }) => keyOf(choice));
  const others = offered.filter(({ choice }) => !own.includes(keyOf(choice)));
  return {
    ...question,
    options: [...question.options, ...others].map((option) => ({
      ...option,
      isOn: !option.isNeeded && isIn(option.choice, chosen),
    })),
  };
};
/**
 * Creates the way of every operation: a name is asked for first, then the host tells what it would
 * do, then the user agrees to that, then it is run. Two rules hold on every way. What is sent as chosen is
 * what the last question showed as chosen. And without another question only that is run whose facts are
 * those that the user agreed to, all of them. It knows no element, so that all of it can be tested.
 */
export function createOperations({
  ask,
  hint,
  nameOf,
  now,
  speaker,
  tell,
}: OperationNeeds): Operating {
  /** The host takes the last preview only, so an earlier one is of no use any more. */
  let waiting:
    | {
        readonly request: number;
        readonly doing: Pending;
        readonly stay?: Stay | undefined;
      }
    | undefined;
  /** The number of the last message that asked for a preview. */
  let lastRead = 0;
  /** Whose question is on the screen; another one takes its place without a cancel. */
  let asking: Pending | undefined;
  /** Those that run, by the number of the preview they were started with. */
  const running = new Map<
    number,
    { readonly request: number; readonly doing: Pending }
  >();

  const forget = () => {
    waiting = undefined;
  };
  const leave = ({ onLeft, press }: Pending) => {
    if (waiting?.doing.press === press) {
      forget();
    }
    asking = asking?.press === press ? undefined : asking;
    onLeft?.();
  };
  /** To be called before each question. */
  const takePlace = (doing: Pending) => {
    if (asking !== undefined && asking.press !== doing.press) {
      leave(asking);
    }
    asking = doing;
  };
  /** Ends what nothing comes of. A question that waits for it stays and says why. */
  const giveUp = (doing: Pending, why: string, stay?: Stay) => {
    if (stay === undefined) {
      leave(doing);
      hint(why);
    } else {
      stay(why);
    }
  };
  /** @param stay - Given when a question waits for it. */
  const read = <N extends OperationName>(doing: Doing<N>, stay?: Stay) => {
    const { input, operation, press } = doing;
    const former = waiting?.doing;
    if (former !== undefined && former.press !== press) {
      leave(former);
    }
    const here = now();
    const sent = BY_ID.includes(operation)
      ? input
      : here && onGraph(input, here.rowOf);
    if (here === undefined || sent === undefined) {
      giveUp(doing, BAR_WORDS.gone, stay);
      return;
    }
    lastRead = speaker.preview(operation, sent, here.graph);
    waiting = { request: lastRead, doing, stay };
  };
  const run = <N extends OperationName>(preview: number, doing: Doing<N>) => {
    const { choice, operation } = doing;
    const request = speaker.run(operation, preview, forHost<N>(choice));
    running.set(preview, { request, doing });
  };
  const askName = <N extends OperationName>(
    doing: Doing<N>,
    problem?: string,
  ): boolean => {
    const question = NAME_QUESTIONS[doing.operation]?.(doing.input, nameOf);
    if (question === undefined) {
      return false;
    }
    takePlace(doing);
    ask(withChosen(question, [], doing.choice), {
      ...(problem !== undefined && { problem }),
      onWay: (to, stay) => turn(doing, to, stay),
      onCancel: () => leave(doing),
      onAgree: (choices, input = doing.input) => {
        asking = undefined;
        read({
          ...{ ...doing, input, agreed: 'name', choice: joined(choices) },
          offered: question.options,
        });
      },
    });
    return true;
  };
  const begin = <N extends OperationName>(doing: Doing<N>, stay?: Stay) => {
    if (!askName(doing)) {
      read(doing, stay);
    }
  };
  /** Goes on in another way. What was agreed to before is about the one that is left. */
  const turn = <N extends OperationName>(
    { isFromBar, onLeft, press }: Pending,
    { input, operation }: AskedOperation<N>,
    stay: Stay,
  ) =>
    begin<N>(
      {
        ...{ operation, input, choice: joined([]), offered: [] },
        ...{ isFromBar, press, ...(onLeft && { onLeft }) },
      },
      stay,
    );
  /**
   * Pulls into a branch as the button of the bar does, once the switch to it was done.
   * @param unsaved - The files that the question about both has told as not saved.
   */
  const pullAfter = ({ input, unsaved = [] }: Doing<'switch-branch'>) => {
    const onto = input.ref.replace('refs/heads/', '');
    if (asking === undefined && waiting === undefined) {
      read<'pull'>({
        ...{ operation: 'pull', input: {}, choice: {}, offered: [] },
        ...{ press: {}, isFromBar: true, onto, unsaved },
      });
    } else {
      // Another preview would take what the user does now out of the hands of the host.
      hint(BAR_WORDS.notPulled);
    }
  };
  const confirm = <N extends OperationName>(
    preview: number,
    question: Confirmation<AskedInputs[N], AskedChoices[N]>,
    facts: string,
    doing: Doing<N>,
  ) => {
    const own = lastRead;
    takePlace(doing);
    ask(withChosen(question, doing.offered, doing.choice), {
      onWay: (to, stay) => turn(doing, to, stay),
      onCancel: () => leave(doing),
      onAgree: (choices, input = doing.input) => {
        asking = undefined;
        const next = {
          ...{ ...doing, input, agreed: { facts } },
          choice: joined(
            question.chooses ? [question.chooses, ...choices] : choices,
          ),
        };
        // The host has forgotten this preview when another way was read since, which was refused.
        if (keyOf(input) === keyOf(doing.input) && lastRead === own) {
          run(preview, next);
        } else {
          read(next);
        }
      },
    });
  };

  return {
    start: (
      operation,
      input,
      { choice = joined([]), isFromBar = false, onLeft, onto } = {},
    ) =>
      begin({
        ...{
          operation,
          input,
          choice,
          offered: [],
          press: {},
          isFromBar,
          onto,
        },
        ...(onLeft && { onLeft }),
      }),
    takePreview: (told) => {
      const { facts, input, operation, preview, refusal } = told;
      const { doing, stay } = waiting ?? {};
      if (waiting?.request !== told.request || !isOf(doing, operation)) {
        return;
      }
      waiting = undefined;
      const wasNamed = doing.agreed === 'name';
      if (refusal !== undefined) {
        const { files = [], reason } = refusal;
        const more = files.length > 0 ? `: ${listed(files.map(quoted))}` : '';
        if (!wasNamed || !askName(doing, REFUSALS[reason])) {
          giveUp(doing, REFUSALS[reason] + more, stay);
        }
        return;
      }
      if (facts === undefined || preview === undefined) {
        giveUp(doing, BAR_WORDS.readFailed, stay);
        return;
      }
      const { head } = facts;
      const isElsewhere =
        doing.onto !== undefined &&
        !(head.kind === 'branch' && head.name === doing.onto);
      if (isElsewhere) {
        giveUp(doing, REFUSALS.changed, stay);
        return;
      }
      const { agreed, choice, input: asked } = doing;
      const { isGoneThere = false, unsaved = [] } = told;
      const certain = CONFIRMATIONS[operation]({
        ...{ asked, choice, facts, input, isGoneThere, nameOf },
      });
      const about = { choice, facts, input, operation, unsaved };
      const plain = withUnsaved(certain, about);
      const key = keyOf([facts, plain.changes]);
      const isToldAlready =
        plain === certain ||
        unsaved.every((file) => doing.unsaved?.includes(file));
      const isAgreed =
        typeof agreed === 'object'
          ? agreed.facts === key
          : isToldAlready &&
            isPlain(operation, plain, {
              ...{ facts, isGoneThere, wasNamed, isFromBar: doing.isFromBar },
            });
      if (isAgreed) {
        run(preview, doing);
      } else {
        // Only the first question of a pull after a switch follows one that has told it.
        const isRepeated = isToldAlready && typeof agreed !== 'object';
        const question = isRepeated ? certain : plain;
        confirm(preview, question, key, { ...doing, unsaved });
      }
    },
    takeEnd: (ended) => {
      const ran = running.get(ended.preview);
      running.delete(ended.preview);
      const { answer, isLate, operation } = ended;
      const doing = ran?.doing;
      const isWayMissing =
        answer.kind === 'refused' && answer.reason === 'way-not-chosen';
      // Nothing is asked over what the user does by now, nor when they come back to the page.
      const isFree = asking === undefined && waiting === undefined && !isLate;
      if (isWayMissing && isFree && isOf(doing, operation) && doing.isFromBar) {
        // Only its fetch told that both sides have commits, so it is read again and asked about.
        read({ ...doing, isFromBar: false });
        return;
      }
      if (ran !== undefined && LEFT.includes(ended.answer.kind)) {
        ran.doing.onLeft?.();
      }
      tell(outcomeOf(ended, nameOf), ended.run);
      const isSwitched = answer.kind === 'done' && isOf(doing, 'switch-branch');
      if (isSwitched && doing.choice.pullsAfter) {
        pullAfter(doing);
      }
    },
    isRunning: (operation) =>
      [...running.values()].some(({ doing }) => isOf(doing, operation)),
    drop: (request, why) => {
      if (waiting?.request === request) {
        const { doing, stay } = waiting;
        forget();
        if (stay === undefined) {
          leave(doing);
        } else {
          stay(why);
        }
      }
      running.forEach((one, preview) => {
        if (one.request === request) {
          running.delete(preview);
          one.doing.onLeft?.();
        }
      });
    },
    reset: () => {
      forget();
      asking = undefined;
      running.clear();
    },
  };
}
