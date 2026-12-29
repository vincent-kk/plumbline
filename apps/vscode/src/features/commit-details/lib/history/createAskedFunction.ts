import type { LineEdit } from '@plumbline/core/tools/blame-engine';
import type { FunctionLink } from '#vscode/features/blame';
import { moveLines } from './moveLines';

/** A line of a document, counted from 0. */
interface Place {
  readonly uri: string;
  readonly line: number;
}

/** The function whose history was asked for, until the user goes elsewhere. */
export interface AskedFunction {
  /** @param cursor - Where the cursor stands meanwhile. */
  ask(link: FunctionLink, cursor: Place | undefined): void;
  /** Moves its lines along a change of the document, and ends it when nothing of it is left. */
  edited(uri: string, edits: readonly LineEdit[]): void;
  /**
   * Gives it as long as it is wanted. The cursor may be anywhere when it is asked for, so only a cursor that goes
   * to another line outside of it ends it.
   * @param at - Where the cursor is; unset while no file is active, which ends nothing.
   * @param isHeld - Whether it stays wherever the cursor goes.
   */
  current(at: Place | undefined, isHeld: boolean): FunctionLink | undefined;
  forget(): void;
}

/** Creates the memory of the one function, empty. */
export function createAskedFunction(): AskedFunction {
  let asked: FunctionLink | undefined;
  /**
   * Where the cursor rests: a line, and after an edit above also the one that it is pushed to, since VS Code tells
   * of the edit first and of the cursor later.
   */
  let rests: readonly Place[] = [];
  const isResting = ({ line, uri }: Place) =>
    rests.some((one) => one.uri === uri && one.line === line);
  return {
    ask: (link, cursor) => {
      [asked, rests] = [link, cursor ? [cursor] : []];
    },
    edited: (uri, edits) => {
      if (asked?.uri === uri) {
        const { name } = asked;
        const lines = edits.reduce<ReturnType<typeof moveLines>>(
          (now, edit) => now && moveLines(now, edit),
          asked,
        );
        asked = lines && { uri, name, ...lines };
      }
      const last = rests.at(-1);
      if (last?.uri === uri) {
        const line = edits.reduce(
          (now, { inserted, removed, start }) =>
            start + removed <= now ? now + inserted - removed : now,
          last.line,
        );
        rests = line === last.line ? rests : [last, { uri, line }];
      }
    },
    current: (at, isHeld) => {
      if (asked !== undefined && at && !isHeld && !isResting(at)) {
        const { lastLine, line, uri } = asked;
        const isInside =
          at.uri === uri && at.line >= line && at.line <= lastLine;
        [asked, rests] = [isInside ? asked : undefined, [at]];
      }
      return asked;
    },
    forget: () => {
      asked = undefined;
    },
  };
}
