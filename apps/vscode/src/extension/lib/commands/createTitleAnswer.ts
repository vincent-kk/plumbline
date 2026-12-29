import * as vscode from 'vscode';
import { ANSWER_MS, type Turning } from '#vscode/tools/page-kit';
import { DRAWN_MS, LONG_FILES } from '../../constants/titleAnswers';

/** Is called with the number of files right before they are opened. */
export type BeforeOpening = (files: number) => Promise<void>;

/** Lets a button in a title bar tell how what it began stands, as `turnIcon` does in a page. */
export interface TitleAnswer extends vscode.Disposable {
  /**
   * Does what the button is for, and nothing while that still runs, or another button that shares its turn.
   * @param act - Tells whether it went well. With many files it calls `beforeOpening`: VS Code stands still then, and the icon has to
   *   turn before.
   */
  run(act: (beforeOpening: BeforeOpening) => Promise<boolean>): Promise<void>;
}

/** Whether something runs that another press may not begin. */
export interface Turn {
  isRunning: boolean;
}

/**
 * Creates it with the button's own icon.
 * @param contextKey - The condition by which the manifest shows the other icons.
 * @param turn - Shared by buttons of which only one may run at a time.
 */
export function createTitleAnswer(
  contextKey: string,
  turn: Turn = { isRunning: false },
): TitleAnswer {
  const tell = async (state?: Turning) =>
    void (await vscode.commands.executeCommand(
      ...(['setContext', contextKey, state] as const),
    ));
  let timer: NodeJS.Timeout | undefined;
  // The window can still have what an extension host before this one said.
  void tell();
  return {
    run: async (act) => {
      if (turn.isRunning) {
        return;
      }
      turn.isRunning = true;
      clearTimeout(timer);
      let isShown = false;
      const show = () => {
        clearTimeout(timer);
        isShown = true;
        return tell('running');
      };
      timer = setTimeout(() => void show(), ANSWER_MS.blink);
      const beforeOpening: BeforeOpening = async (files) => {
        if (files >= LONG_FILES) {
          await show();
          await new Promise((done) => setTimeout(done, DRAWN_MS));
        }
      };
      let isDone = false;
      try {
        isDone = await act(beforeOpening);
      } finally {
        turn.isRunning = false;
        clearTimeout(timer);
        if (isShown && isDone) {
          void tell('done');
          timer = setTimeout(() => void tell(), ANSWER_MS.done);
        } else {
          void tell();
        }
      }
    },
    dispose: () => clearTimeout(timer),
  };
}
