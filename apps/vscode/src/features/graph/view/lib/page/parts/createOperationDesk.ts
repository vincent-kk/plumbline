import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { HostMessage } from '#vscode/features/graph/host';
import { OPERATION_NAMES } from '#vscode/features/graph/view/constants/operationNames';
import type { AskedOrder } from '#vscode/features/graph/view/types/asked';
import type { Target } from '#vscode/features/graph/view/types/menuNeeds';
import type { NameOf } from '#vscode/features/graph/view/types/nameOf';
import type { Speaker } from '#vscode/features/graph/view/types/speaker';
import type { StandingAct } from '#vscode/features/graph/view/types/standing';
import type { GraphModel } from '../../model/createGraphModel';
import { createTurns, type TurningTool } from '../../model/createTurns';
import type { RepositoryFacts } from '../../model/createRepositoryFacts';
import { noteOf } from '../../operations/noteOf';
import { STOP_QUESTION } from '../../operations/stopQuestion';
import {
  createOperations,
  type OperationNeeds,
} from '../../operations/createOperations';
import { goToRemote } from '../../operations/goToRemote';
import { INPUTS } from '../../operations/inputs';
import { standingOf } from '../../operations/standingOf';
import { subjectOf } from '../../words/subjectOf';
import { askUser } from '../askUser';
import { createNotices } from '../createNotices';
import { createRunLine, type RunningNow } from '../createRunLine';
import type { Toolbar } from '../createToolbar';
import { element, setText } from '#vscode/tools/page-kit/elements';

type Told<K extends HostMessage['kind']> = Extract<
  HostMessage,
  { readonly kind: K }
>;

/** The buttons of the bar that show how an operation goes, also when a menu began it. */
const TOOLS: Readonly<Partial<Record<OperationName, TurningTool>>> = {
  fetch: 'fetch',
  pull: 'pull',
  'push-branch': 'push',
  'push-tag': 'push',
};

/** Names what is no operation in the line of the runs, whose numbers begin at 1. */
const WAITING = 0;

/** What operations are about, and what they have the page do. */
export interface OperationDeskNeeds {
  readonly model: Pick<GraphModel, 'shown' | 'changes' | 'refs' | 'state'>;
  readonly facts: Pick<RepositoryFacts, 'branches' | 'opened'>;
  readonly speaker: Speaker;
  readonly nameOf: NameOf;
  readonly hint: (text: string) => void;
  /** Hears whether the last rewrite can be taken back. */
  readonly onUndoable: Toolbar['allowUndo'];
  /** Shows how an operation goes in the button of its kind. */
  readonly onTurn: Toolbar['turn'];
  /** Takes the focus when a question or a notice goes with what had it. */
  readonly onLeave: () => void;
}

/** Starts operations, asks what they need, and tells how they stand and end. */
export interface OperationDesk {
  /** Holds what is told as long as it is so. */
  readonly root: HTMLElement;
  /** Shows what runs; it has its place over the names of the columns. */
  readonly runs: HTMLElement;
  /** Starts it. For a new branch that follows a remote one it takes the local one of its name when there is one. */
  start(operation: OperationName, target: Target): void;
  /** Starts what is about no commit of the graph. */
  startAlone(
    operation: Exclude<OperationName, 'undo-rewrite'>,
    ref?: string,
  ): void;
  /**
   * Starts what a button of the bar says, which is asked about only when there is something to choose. While that runs the
   * button does nothing: its icon turns, and a note would say no more.
   * @param ref - The branch that is checked out.
   */
  press(operation: 'fetch' | 'pull' | 'push-branch', ref: string): void;
  /**
   * Gives the commits of the branch another order.
   * @param onLeft - Called when nothing comes of it.
   */
  rewrite(order: AskedOrder, onLeft?: () => void): void;
  /** Takes the last rewrite back, as long as that can be done. */
  undoLast(): void;
  isRunning(operation: OperationName): boolean;
  /** Gives the text that the user wrote in the question asked last. */
  written(): string | undefined;
  /** Shows among what runs that the page waits for something else, or that it does not any more. */
  wait(now?: RunningNow): void;
  /** Tells what is so for a while, by what the graph has now. */
  stand(): void;
  take(
    message: Told<'preview' | 'step' | 'run-ended' | 'undo' | 'note-act'>,
  ): void;
  /**
   * Ends a preview or a run that the host refused.
   * @param why - Said in the question that waits for it.
   */
  drop(request: number, why: string): void;
  /** Lets go of everything, as for another repository; a run goes on. */
  reset(): void;
}

/** Creates it. */
export function createOperationDesk(
  page: HTMLElement,
  needs: OperationDeskNeeds,
): OperationDesk {
  const { facts, model, nameOf, onLeave, onTurn, onUndoable, speaker } = needs;
  const { say } = speaker;
  /** The commit of the last rewrite, as long as that can be taken back. */
  let undone: string | undefined;
  let written: OperationDesk['written'] = () => undefined;
  const ask: OperationNeeds['ask'] = (question, asked) => {
    // Nothing is asked before a repository was opened.
    if (facts.opened !== undefined) {
      const { limits } = facts.opened;
      written = askUser(page, question, {
        ...{ ...asked, limits, onClose: onLeave },
      });
    }
  };
  const operations = createOperations({
    ...{ ask, nameOf, speaker, hint: needs.hint },
    now: () => {
      const { shown } = model;
      return (
        shown && {
          graph: shown.graph,
          rowOf: (id) => {
            const row = shown.rowOf(id);
            return row === undefined ? undefined : shown.hostRow(row);
          },
        }
      );
    },
    tell: (outcome, run) => {
      setText(ended, outcome.text);
      if (outcome.isTold) {
        say({ kind: 'notify', ...noteOf(outcome, run) });
      }
    },
  });
  const start = <N extends OperationName>(operation: N, target: Target) =>
    operations.start(operation, INPUTS[operation](target));
  const startAlone: OperationDesk['startAlone'] = (operation, ref = '') =>
    start(operation, { commit: '', ref, remote: '' });
  /** @param onto - The branch that it is meant for, when that is not whichever is checked out. */
  const pressOn = (
    operation: Parameters<OperationDesk['press']>[0],
    ref: string,
    onto?: string,
  ) => {
    if (!operations.isRunning(operation)) {
      const target = { commit: '', ref, remote: '' };
      operations.start(operation, INPUTS[operation](target), {
        ...{ isFromBar: true, ...(onto !== undefined && { onto }) },
      });
    }
  };
  const goThere = (target: Target) => {
    const { choice, input, operation } = goToRemote(target, facts.branches);
    if (operation === 'pull') {
      pressOn(operation, '', INPUTS['track-branch'](target).name);
    } else {
      operations.start(operation, input, { choice });
    }
  };
  const doAct = (act: Told<'note-act'>['act']) => {
    if (act.kind !== 'operation') {
      say(act);
    } else if (act.operation === 'fetch') {
      startAlone(act.operation);
    } else {
      const { commit, operation, ref } = act;
      start(operation, { commit, ref, remote: '' });
    }
  };
  const doStanding: Readonly<Record<StandingAct, () => void>> = {
    resolve: () => say({ kind: 'open-source-control' }),
    continue: () => startAlone('continue'),
    abort: () => startAlone('abort'),
    optimize: () => say({ kind: 'optimize' }),
  };
  const notices = createNotices((act) => doStanding[act](), onLeave);
  const line = createRunLine(onLeave);
  /** Says every end to a screen reader; the others see most of them in the graph. */
  const ended = element('div', { class: 'unseen', role: 'status' });
  const turns = createTurns();
  const step = ({
    canCancel,
    canForceStop,
    input,
    operation,
    run,
    step: { name },
  }: Told<'step'>) => {
    const text = [OPERATION_NAMES[operation], subjectOf(input)]
      .filter(Boolean)
      .join(' ');
    // The same words twice are said once, so those of the last end go first.
    setText(ended, '');
    const tool = TOOLS[operation];
    if (tool !== undefined) {
      onTurn(tool, turns.begin(tool, run));
    }
    line.running(run, {
      text,
      ...(canCancel && { onCancel: () => say({ kind: 'cancel', run }) }),
      ...(canForceStop && {
        onStop: () =>
          ask(STOP_QUESTION, {
            onAgree: () => say({ kind: 'force-stop', run, step: name }),
          }),
      }),
    });
  };
  return {
    root: element('div', {}, ended, notices.root),
    ...{ runs: line.root, startAlone },
    press: (operation, ref) => pressOn(operation, ref),
    start: (operation, target) =>
      operation === 'track-branch' ? goThere(target) : start(operation, target),
    rewrite: (order, onLeft) =>
      operations.start('rewrite', order, onLeft && { onLeft }),
    undoLast: () => {
      if (undone !== undefined) {
        start('undo-rewrite', { commit: undone, ref: '', remote: '' });
      }
    },
    isRunning: operations.isRunning,
    written: () => written(),
    wait: (now) => line.running(WAITING, now),
    stand: () =>
      notices.stand(
        standingOf(
          ...([model.changes, model.refs, model.state] as const),
          facts.opened,
        ),
      ),
    take: (message) => {
      switch (message.kind) {
        case 'preview':
          operations.takePreview(message);
          break;
        case 'step':
          step(message);
          break;
        case 'run-ended': {
          const { answer, isLate, operation, run } = message;
          // A pull from a branch that is gone brought nothing, and a check beside its note would say that it did.
          const isDone =
            answer.kind === 'done' &&
            answer.text === undefined &&
            !(operation === 'pull' && 'gone' in answer.done);
          line.running(run);
          const tool = TOOLS[operation];
          if (tool !== undefined) {
            onTurn(tool, turns.end(tool, run, isDone && !isLate));
          }
          operations.takeEnd(message);
          break;
        }
        case 'undo':
          undone = message.commit;
          onUndoable(message.of);
          break;
        case 'note-act':
          doAct(message.act);
          break;
      }
    },
    drop: operations.drop,
    reset: () => {
      operations.reset();
      notices.clear();
      line.clear();
      setText(ended, '');
      turns.clear();
      (['fetch', 'pull', 'push'] as const).forEach((tool) => onTurn(tool));
      undone = undefined;
      onUndoable(undefined);
    },
  };
}
