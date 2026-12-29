import * as vscode from 'vscode';
import type {
  Change,
  CommentVerdict,
  LineRange,
} from '@plumbline/core/features/pull-request/diff';
import { REVIEW_TEXT } from '../../constants/presentation';
import { pairKey } from '../open/pairKey';
import type { Pair } from '../open/pairOf';
import { changesInUse, type Compared } from './changesInUse';
import { comparedIn } from './comparedIn';
import { placeIn } from './placeIn';

/** Dims what differs in comments alone. */
export interface Dimming extends vscode.Disposable {
  /**
   * Judges a comparison that VS Code has opened, and dims it as long as it is open. One whose documents are not open was
   * overtaken by another and is not judged.
   * @param judge - Is ended when the comparison is closed or opened again.
   */
  follow(
    pair: Pair,
    judge: (signal: AbortSignal) => Promise<CommentVerdict>,
  ): Promise<void>;
}

interface Followed extends Compared {
  /** None before the judgement. */
  readonly changes: readonly Change[];
  /** Ends its judgement. */
  readonly judging: AbortController;
}

/** Leaves the places of the old side alone. */
const withoutHead = (changes: readonly Change[]): readonly Change[] =>
  changes.map(({ base }) => ({ base, head: { start: 0, end: 0 } }));

/** Tells whether a place has more than empty lines, which have nothing to dim and are no comment. */
const hasLetters = (
  document: vscode.TextDocument,
  { start, end }: LineRange,
): boolean => {
  let line = start;
  while (line < end && document.lineAt(line).isEmptyOrWhitespace) {
    line += 1;
  }
  return line < end;
};

/** Creates it with nothing to follow. */
export function createDimming(): Dimming {
  const { border, color, label, margin, opacity } = REVIEW_TEXT.commentsOnly;
  const faint = vscode.window.createTextEditorDecorationType({ opacity });
  const told = vscode.window.createTextEditorDecorationType({
    after: {
      ...{ border, contentText: label, margin },
      color: new vscode.ThemeColor(color),
    },
  });
  const followed = new Map<string, Followed>();
  /** The editors that have something of this, which has to go when they show something else. */
  const drawn = new WeakSet<vscode.TextEditor>();

  /** Lists the changes that have something to dim in an editor, each with its place there. */
  const shownIn = (editor: vscode.TextEditor) => {
    const { document } = editor;
    const pair = comparedIn(editor);
    const one = pair && followed.get(pairKey(pair));
    if (one === undefined) {
      return [];
    }
    return one.changes
      .map((change) => ({ change, place: placeIn(one, document, change) }))
      .filter(
        ({ place }) =>
          // A document that could not be read says so in place of its text.
          place.end <= document.lineCount && hasLetters(document, place),
      );
  };
  const draw = () => {
    const inUse = changesInUse(followed);
    for (const editor of vscode.window.visibleTextEditors) {
      const shown = shownIn(editor);
      if (shown.length === 0 && !drawn.delete(editor)) {
        continue;
      }
      if (shown.length > 0) {
        drawn.add(editor);
      }
      editor.setDecorations(
        faint,
        shown
          .filter(({ change }) => !inUse.has(change))
          .map(
            ({ place: { start, end } }) =>
              new vscode.Range(start, 0, end - 1, Number.MAX_SAFE_INTEGER),
          ),
      );
      editor.setDecorations(
        told,
        shown.map(({ place }) => editor.document.lineAt(place.start).range),
      );
    }
  };
  const change = (
    uri: string,
    changed: (one: Followed) => Followed | undefined,
  ) => {
    let isFollowed = false;
    for (const [key, one] of followed) {
      if (one.left === uri || one.right === uri) {
        isFollowed = true;
        const next = changed(one);
        if (next === undefined) {
          one.judging.abort();
          followed.delete(key);
        } else {
          followed.set(key, next);
        }
      }
    }
    if (isFollowed) {
      draw();
    }
  };

  const listening = vscode.Disposable.from(
    vscode.window.onDidChangeVisibleTextEditors(draw),
    vscode.window.onDidChangeActiveTextEditor(draw),
    vscode.window.onDidChangeTextEditorSelection(draw),
    vscode.window.tabGroups.onDidChangeTabs(draw),
    vscode.workspace.onDidChangeTextDocument(
      ({ contentChanges, document: { uri } }) => {
        if (contentChanges.length > 0) {
          // The left side is a commit, which nobody can edit.
          change(String(uri), (one) => ({
            ...one,
            changes: withoutHead(one.changes),
          }));
        }
      },
    ),
    vscode.workspace.onDidCloseTextDocument(({ uri }) =>
      change(String(uri), () => undefined),
    ),
  );
  return {
    follow: async (pair, judge) => {
      const { textDocuments } = vscode.workspace;
      const open = new Set(textDocuments.map(({ uri }) => String(uri)));
      if (!open.has(pair.left) || !open.has(pair.right)) {
        return;
      }
      const key = pairKey(pair);
      followed.get(key)?.judging.abort();
      const judging = new AbortController();
      const { signal } = judging;
      followed.set(key, { ...pair, changes: [], judging });
      const verdict = await judge(signal).catch(() => undefined);
      const now = followed.get(key);
      if (signal.aborted || now === undefined) {
        return;
      }
      if (verdict?.kind === 'judged') {
        const { changes, isHead } = verdict;
        const right = vscode.workspace.textDocuments.find(
          ({ uri }) => String(uri) === pair.right,
        );
        followed.set(key, {
          ...now,
          changes:
            right && isHead(right.getText()) ? changes : withoutHead(changes),
        });
      }
      // Also without a judgement: what an earlier one dimmed may be there still.
      draw();
    },
    dispose: () => {
      listening.dispose();
      followed.forEach(({ judging }) => judging.abort());
      followed.clear();
      faint.dispose();
      told.dispose();
    },
  };
}
