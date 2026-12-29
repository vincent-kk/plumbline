import * as vscode from 'vscode';
import type { BlameAnswer } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import { FILE_BLAME_STYLE } from '../../constants/fileBlame';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import type { LineSpan } from '../../types/lineSpan';
import { hasNoBlame } from '../rules/hasNoBlame';
import { wrapsLines } from '../rules/wrapsLines';
import { createBandTypes } from './createBandTypes';
import { fileBlameBands } from './fileBlameBands';

/** Lines `start` to `end` as whole-line ranges. */
const toRange = ({ start, end }: LineSpan) =>
  new vscode.Range(start, 0, end, 0);

/** Whole-file blame (cards `len-13`, `len-19`), which is on or off for the whole window. */
export interface FileBlameLens extends vscode.Disposable {
  isOn(): boolean;
  /**
   * Tells whether an editor shows it, or will once its blame is there, and can have the column of commits with it: at once, or
   * once its lines do not wrap.
   */
  canShowCommits(editor: vscode.TextEditor): boolean;
  /** Tells whether the editor has that column. */
  showsCommits(editor: vscode.TextEditor): boolean;
  /** Turns it on or off and draws every editor. */
  toggle(): void;
  toggleCommits(): void;
  /** Changes the style, and turns it on for the commits when it is off. */
  setCommits(isWanted: boolean): void;
  /** Draws one editor, and writes the counts of its bands into the record for the test snapshot. */
  render(editor: vscode.TextEditor): Promise<void>;
  /** Draws the shown bands again when the theme is of another kind than before. */
  recolor(kind: vscode.ColorThemeKind): void;
}

/**
 * Creates it: every shown file with a blame gets age bands over all its lines. They go to an editor only when its table or
 * their colors changed, so that scrolling passes nothing.
 * @param records - The open documents' records.
 */
export function createFileBlameLens(
  deps: Pick<
    BlameDependencies,
    'commits' | 'nowSeconds' | 'fileBlameStyle' | 'keepFileBlameStyle'
  >,
  records: ReadonlyMap<string, DocumentRecord>,
): FileBlameLens {
  let isOn = false;
  // VS Code gives the sides of a comparison no view column.
  const isShownIn = ({ document, viewColumn }: vscode.TextEditor) => {
    const record = records.get(document.uri.toString());
    return (
      isOn &&
      viewColumn !== undefined &&
      record?.shows === undefined &&
      !hasNoBlame(record)
    );
  };
  const isStyleOfCommits = () =>
    deps.fileBlameStyle() === FILE_BLAME_STYLE.bandsAndCommits;
  const hasCommits = () => isOn && isStyleOfCommits();
  // VS Code draws what is before a line at its first row only, so the next rows of a line that wraps would go below the column.
  const showsCommits = (editor: vscode.TextEditor) =>
    isStyleOfCommits() && isShownIn(editor) && !wrapsLines(editor.document);
  const drawAll = () => {
    for (const editor of vscode.window.visibleTextEditors) {
      void render(editor);
    }
  };
  let themeKind = vscode.window.activeColorTheme.kind;
  let bands = createBandTypes(themeKind);
  /** What each editor's bands show; `answer` is unset when the names could not be read. */
  const drawn = new WeakMap<
    vscode.TextEditor,
    {
      answer: BlameAnswer | undefined;
      types: vscode.TextEditorDecorationType[];
      counts: number[];
    }
  >();
  const clear = (editor: vscode.TextEditor) => {
    if (drawn.delete(editor)) {
      for (const type of bands) {
        editor.setDecorations(type, []);
      }
    }
  };
  const render = async (editor: vscode.TextEditor) => {
    const uri = editor.document.uri.toString();
    const record = records.get(uri);
    const answer = record?.answer;
    if (
      !isShownIn(editor) ||
      answer === undefined ||
      record?.file === undefined
    ) {
      clear(editor);
      if (record !== undefined) {
        record.fileBlame = undefined;
      }
      return;
    }
    const shown = drawn.get(editor);
    if (shown?.answer === answer && shown.types === bands) {
      record.fileBlame = { bands: shown.counts };
      return;
    }
    const commits = new Set<Sha>(
      answer.blame.groups.map((group) => group.commit),
    );
    const read = await deps.commits.read(record.file.worktree, [...commits]);
    if (records.get(uri)?.answer !== answer || !isShownIn(editor)) {
      return;
    }
    const infos = read.ok ? read.value : new Map();
    const spans = fileBlameBands(answer.blame, infos, deps.nowSeconds());
    const all = [...spans.ages, spans.uncommitted];
    all.forEach((band, i) =>
      editor.setDecorations(bands[i]!, band.map(toRange)),
    );
    const counts = all.map((band) => band.length);
    drawn.set(editor, {
      ...{ answer: read.ok ? answer : undefined, types: bands, counts },
    });
    record.fileBlame = { bands: counts };
  };
  const toggle = () => {
    isOn = !isOn;
    drawAll();
  };
  const setCommits = (isWanted: boolean) => {
    if (isWanted === hasCommits()) {
      return;
    }
    if (isWanted !== isStyleOfCommits()) {
      const { bands: alone, bandsAndCommits } = FILE_BLAME_STYLE;
      // The setting draws it once it has changed.
      deps.keepFileBlameStyle(isWanted ? bandsAndCommits : alone);
    }
    if (!isOn) {
      toggle();
    }
  };
  return {
    isOn: () => isOn,
    canShowCommits: isShownIn,
    showsCommits,
    toggle,
    toggleCommits: () => setCommits(!hasCommits()),
    setCommits,
    render,
    recolor: (kind) => {
      if (kind === themeKind) {
        return;
      }
      themeKind = kind;
      // Disposing a type removes what it drew.
      bands.forEach((type) => type.dispose());
      bands = createBandTypes(kind);
      drawAll();
    },
    dispose: () => {
      for (const type of bands) {
        type.dispose();
      }
    },
  };
}
