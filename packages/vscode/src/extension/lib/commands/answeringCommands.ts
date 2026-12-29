import * as vscode from 'vscode';
import { TITLE_ANSWERS } from '../../constants/titleAnswers';
import {
  createTitleAnswer,
  type BeforeOpening,
  type Turn,
} from './createTitleAnswer';

/**
 * What each of these buttons does, and whether that went well.
 * @param asked - What VS Code gives with a press; the address of the tab for a button above an editor.
 */
type Acts = Readonly<
  Record<
    keyof typeof TITLE_ANSWERS,
    (beforeOpening: BeforeOpening, asked: unknown) => Promise<boolean>
  >
>;

/** They change what a tab holds, so only one of them runs at a time: two would have the files of both open at once. */
const PAGES = [
  ...(['previousOfCommit', 'nextOfCommit'] as const),
  ...(['previousOfReview', 'nextOfReview'] as const),
] as const;
const OTHERS = ['refresh', 'openAll', 'openCommit'] as const;

/** Gives the commands of the buttons in title bars that one waits for, by their ids, and what ends with them. */
export function answeringCommands(acts: Acts): {
  readonly commands: Readonly<
    Record<string, (asked?: unknown) => Promise<void>>
  >;
  readonly answers: vscode.Disposable;
} {
  const make = (name: keyof typeof TITLE_ANSWERS, turn?: Turn) => {
    const { command, contextKey } = TITLE_ANSWERS[name];
    const answer = createTitleAnswer(contextKey, turn);
    return { command, act: acts[name], answer };
  };
  const turn: Turn = { isRunning: false };
  const made = [
    ...OTHERS.map((name) => make(name)),
    ...PAGES.map((name) => make(name, turn)),
  ];
  return {
    commands: Object.fromEntries(
      made.flatMap(({ act, answer, command }) => {
        const run = (asked?: unknown) =>
          answer.run((beforeOpening) => act(beforeOpening, asked));
        // The check is pressed for the same thing; what runs already is not begun again.
        return [command, `${command}.running`, `${command}.done`].map((id) => [
          id,
          run,
        ]);
      }),
    ),
    answers: vscode.Disposable.from(...made.map(({ answer }) => answer)),
  };
}
