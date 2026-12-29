import * as vscode from 'vscode';
import {
  type CommitInfo,
  type FileBlame,
  isUncommitted,
} from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import { FILE_BLAME } from '../../constants/fileBlame';
import type { BlameDependencies } from '../../types/blameDependencies';
import type { DocumentRecord } from '../../types/documentRecord';
import type { LineSpan } from '../../types/lineSpan';
import { visibleLines } from '../documents/utils/visibleLines';
import { readLetters } from '../hover/readLetters';
import { shownTable } from '../rules/shownTable';
import { columnCells } from './columnCells';
import { type ColumnTypes, createColumnTypes } from './createColumnTypes';
import { createPictureAddresses } from './createPictureAddresses';
import { decorationWindow } from './decorationWindow';
import { pictureDrop } from './pictureDrop';
import { pictureSide } from './pictureSide';
import { toldLines } from './toldLines';

/** The commits beside the code, with which whole-file blame can be shown. */
export interface CommitColumn extends vscode.Disposable {
  /** Draws an editor when something of it changed, and writes into the record of its document what a test in a window reads. */
  render(editor: vscode.TextEditor): Promise<void>;
}

/** What the column of an editor was drawn from. */
interface Drawn {
  readonly table: FileBlame | undefined;
  /** The version of the document. */
  readonly version: number;
  /** The width of the pictures; missing while the user wants none. */
  readonly side: number | undefined;
  /** How far they are let down. */
  readonly drop: number;
  /** How many letters of a title there is room for. */
  readonly titleWidth: number;
  readonly windows: readonly LineSpan[];
  /** When, in Unix seconds. */
  readonly at: number;
  /** The picture of each commit that is told. */
  readonly pictures: ReadonlyMap<Sha, string>;
  /** Whether every commit could be read. */
  readonly isWhole: boolean;
}

const atStart = (line: number) => new vscode.Range(line, 0, line, 0);
/** Whether a change makes or takes a line, or puts others in the place of some. */
const movesLines = ({ range, text }: vscode.TextDocumentContentChangeEvent) =>
  range.start.line !== range.end.line || /[\r\n]/.test(text);

/**
 * Creates the column left of the code: the age, the author's picture and the title of a commit, at the first of its lines. Every
 * line of the file has the same place for it, so that the code begins at one place, also in the lines that VS Code keeps at the top.
 * What the lines tell is passed to an editor when its table, its text or a picture changed, and before a line without it comes into
 * sight; the places are passed once, and again when lines come or go.
 * @param records - The open documents' records, by URI.
 * @param isShownIn - Tells whether an editor has the column.
 */
export function createCommitColumn(
  deps: Pick<
    BlameDependencies,
    | 'commits'
    | 'fileBlameTitleWidth'
    | 'hoverSettings'
    | 'nowSeconds'
    | 'pullRequests'
    | 'usualLineRatio'
  >,
  records: ReadonlyMap<string, DocumentRecord>,
  isShownIn: (editor: vscode.TextEditor) => boolean,
): CommitColumn {
  const addressOf = createPictureAddresses();
  /** Made with the first column, and anew when the user wants pictures or none any more, or titles of another width. */
  let types: ColumnTypes | undefined;
  /** The room for a title that they were made with. */
  let typesWidth = 0;
  let drawn = new WeakMap<vscode.TextEditor, Drawn>();
  /** The editors whose lines have their places. */
  let placed = new WeakSet<vscode.TextEditor>();
  /** The last call for each editor; one before it that still waits for names draws nothing. */
  const latest = new WeakMap<vscode.TextEditor, symbol>();
  const recordOf = ({ document }: vscode.TextEditor) =>
    records.get(document.uri.toString());
  const dispose = () => {
    // Disposing a type removes what it drew.
    Object.values(types ?? {}).forEach((type) => type.dispose());
    types = undefined;
    drawn = new WeakMap();
    placed = new WeakSet();
  };
  const typesFor = (hasPictures: boolean, titleWidth: number) => {
    const isOther =
      hasPictures !== (types?.picture !== undefined) ||
      titleWidth !== typesWidth;
    if (types !== undefined && isOther) {
      dispose();
    }
    types ??= createColumnTypes(hasPictures, titleWidth);
    typesWidth = titleWidth;
    return types;
  };
  /** Gives every line of an editor its place. VS Code moves them with the text, but a new line has none, and one that goes leaves its own. */
  const place = (editor: vscode.TextEditor, { room }: ColumnTypes) => {
    placed.add(editor);
    editor.setDecorations(
      room,
      Array.from({ length: editor.document.lineCount }, (_, line) =>
        atStart(line),
      ),
    );
  };
  const clear = (editor: vscode.TextEditor) => {
    drawn.delete(editor);
    if (placed.delete(editor)) {
      Object.values(types ?? {}).forEach((type) =>
        editor.setDecorations(type, []),
      );
      // VS Code does not draw the lines at the top again; a type that is gone leaves nothing in them.
      if (!vscode.window.visibleTextEditors.some((one) => placed.has(one))) {
        dispose();
      }
    }
    const record = recordOf(editor);
    if (record !== undefined) {
      record.commitColumn = undefined;
    }
  };
  const windowsOf = (editor: vscode.TextEditor, margin: number) =>
    decorationWindow(visibleLines(editor), editor.document.lineCount, margin);
  const isCurrent = (
    editor: vscode.TextEditor,
    now: Pick<Drawn, 'drop' | 'side' | 'table' | 'titleWidth' | 'version'>,
  ) => {
    const was = drawn.get(editor);
    return (
      was?.isWhole === true &&
      was.table === now.table &&
      was.version === now.version &&
      was.side === now.side &&
      was.drop === now.drop &&
      was.titleWidth === now.titleWidth &&
      deps.nowSeconds() - was.at <= FILE_BLAME.agesKeptSeconds &&
      windowsOf(editor, FILE_BLAME.slackLines).every((needed) =>
        was.windows.some(
          ({ end, start }) => start <= needed.start && needed.end <= end,
        ),
      )
    );
  };
  const render = async (editor: vscode.TextEditor) => {
    const { document } = editor;
    const call = Symbol(document.uri.path);
    latest.set(editor, call);
    const record = recordOf(editor);
    const table = record && shownTable(record, document.isDirty);
    // While another blame is on its way the room stays, or the code would go aside and come back.
    const hasPlace = table !== undefined || placed.has(editor);
    if (record?.file === undefined || !hasPlace || !isShownIn(editor)) {
      clear(editor);
      return;
    }
    const { worktree } = record.file;
    const letters = readLetters(document, deps.usualLineRatio);
    const side = deps.hoverSettings().showAuthorPicture
      ? pictureSide(letters)
      : undefined;
    const drop = pictureDrop(letters, side ?? 0);
    const titleWidth = deps.fileBlameTitleWidth();
    const { version } = document;
    if (isCurrent(editor, { drop, side, table, titleWidth, version })) {
      return;
    }
    const windows = windowsOf(editor, FILE_BLAME.marginLines);
    const told = toldLines(table, windows);
    const ownTypes = typesFor(side !== undefined, titleWidth);
    if (!placed.has(editor)) {
      place(editor, ownTypes);
    }
    const commits = [
      ...new Set(
        told.map(({ commit }) => commit).filter((one) => !isUncommitted(one)),
      ),
    ];
    const read =
      commits.length === 0
        ? undefined
        : await deps.commits.read(worktree, commits);
    const isLast = latest.get(editor) === call && types === ownTypes;
    if (!isLast || recordOf(editor) !== record) {
      return;
    }
    const infos: ReadonlyMap<Sha, CommitInfo> = read?.ok
      ? read.value
      : new Map();
    const pictures = new Map(
      side === undefined
        ? []
        : commits.map(
            (one) => [one, deps.pullRequests.picture(worktree, one)] as const,
          ),
    );
    const nowSeconds = deps.nowSeconds();
    const cells = told.map((one) =>
      columnCells(one, {
        ...{ drop, infos, nowSeconds, titleWidth },
        pictureOf: (commit) => {
          const picture = pictures.get(commit);
          return picture === undefined || side === undefined
            ? undefined
            : addressOf(picture, side);
        },
      }),
    );
    const { picture, rule, title, when } = ownTypes;
    editor.setDecorations(
      when,
      cells.map((one) => one.when),
    );
    if (picture !== undefined) {
      editor.setDecorations(
        picture,
        cells.map((one) => one.picture),
      );
    }
    editor.setDecorations(
      title,
      cells.map((one) => one.title),
    );
    editor.setDecorations(
      rule,
      told.filter(({ line }) => line > 0).map(({ line }) => atStart(line)),
    );
    drawn.set(editor, {
      ...{ at: nowSeconds, drop, pictures, side, table },
      ...{ titleWidth, version, windows },
      isWhole: commits.every((one) => infos.has(one)),
    });
    record.commitColumn = { lines: windows, commits: told.length };
  };
  const listening = deps.pullRequests.onChange((wt) => {
    for (const editor of vscode.window.visibleTextEditors) {
      const was = drawn.get(editor);
      const isOutdated =
        recordOf(editor)?.file?.worktree.gitDir === wt.gitDir &&
        [...(was?.pictures ?? [])].some(
          ([commit, one]) => deps.pullRequests.picture(wt, commit) !== one,
        );
      if (was !== undefined && isOutdated) {
        drawn.set(editor, { ...was, isWhole: false });
        void render(editor);
      }
    }
  });
  const moving = vscode.workspace.onDidChangeTextDocument(
    ({ contentChanges, document }) => {
      if (types !== undefined && contentChanges.some(movesLines)) {
        for (const editor of vscode.window.visibleTextEditors) {
          if (editor.document === document && placed.has(editor)) {
            place(editor, types);
          }
        }
      }
    },
  );
  return {
    render,
    dispose: () => {
      listening.dispose();
      moving.dispose();
      dispose();
    },
  };
}
