import * as vscode from 'vscode';
import type { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';

/** An editor that records each `setDecorations` call. */
export class FakeEditor implements vscode.TextEditor {
  selection: vscode.Selection;
  selections: readonly vscode.Selection[];
  visibleRanges: readonly vscode.Range[] = [new vscode.Range(0, 0, 10, 0)];
  options = {};
  /** An editor of its own has one, and a side of a comparison has none. */
  viewColumn: vscode.ViewColumn | undefined = 1;
  readonly drawn: Array<{
    type: vscode.TextEditorDecorationType;
    ranges: readonly vscode.Range[] | readonly vscode.DecorationOptions[];
  }> = [];

  constructor(
    readonly document: FakeDocument,
    line = 0,
  ) {
    this.selection = new vscode.Selection(line, 0, line, 0);
    this.selections = [this.selection];
  }

  setDecorations(
    type: vscode.TextEditorDecorationType,
    ranges: readonly vscode.Range[] | readonly vscode.DecorationOptions[],
  ): void {
    this.drawn.push({ type, ranges });
  }
  async edit(): Promise<boolean> {
    return false;
  }
  async insertSnippet(): Promise<boolean> {
    return false;
  }
  revealRange(): void {}
  show(): void {}
  hide(): void {}
}
