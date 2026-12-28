import * as vscode from 'vscode';
import { PRESENTATION } from '../../constants/presentation';

/** The decorations that the column is made of. */
export interface ColumnTypes {
  /** The empty place that every line has, as wide as all cells of one that tells of a commit. */
  readonly room: vscode.TextEditorDecorationType;
  /** These cells, from the left. Each lies over the place and takes none of its own. */
  readonly when: vscode.TextEditorDecorationType;
  /** Missing while the user wants no pictures. */
  readonly picture?: vscode.TextEditorDecorationType;
  readonly title: vscode.TextEditorDecorationType;
  /** The rule above a line. */
  readonly rule: vscode.TextEditorDecorationType;
}

/** A cell, measured in letters. */
interface CellPlace {
  readonly width: number;
  /** The space to its left and its right; one below 0 moves it over what is before it. */
  readonly left?: number;
  readonly right?: number;
  /** What is in it at every line. */
  readonly text?: string;
}

const inLetters = (count: number) => `${count}ch`;
/** What is typed at the beginning of a line comes behind its cells. */
const rangeBehavior = vscode.DecorationRangeBehavior.OpenClosed;

/** Makes a cell before a line, whose text or picture comes with each line unless one is given. */
const cell = ({ left = 0, right = 0, text, width }: CellPlace) =>
  vscode.window.createTextEditorDecorationType({
    before: {
      color: new vscode.ThemeColor(PRESENTATION.commitColumn.color),
      margin: `0 ${inLetters(right)} 0 ${inLetters(left)}`,
      width: inLetters(width),
      ...(text !== undefined && { contentText: text }),
    },
    rangeBehavior,
  });

/**
 * Lays a cell over the place that a line has. It takes no room by itself: VS Code drops the look of a text that no line has any more,
 * and a line that is kept at the top is not drawn again then, so it can lose one cell and keep another.
 * @param whole - How wide the place is.
 * @param from - Where the cell begins in it.
 */
const over = (whole: number, from: number, width: number): CellPlace => ({
  ...{ left: from - whole, width, right: whole - from - width },
});

/**
 * Makes cells that stand in this order. VS Code draws what is before a line at one place in the order of the names of the types, as
 * texts, in which the tenth comes before the ninth. All are before the line: one that is behind the same place would have the
 * cursor, the code lenses and the lines of the indentation to its left.
 */
function inOrder(
  places: readonly CellPlace[],
): readonly vscode.TextEditorDecorationType[] {
  const cells = places.map((place) => cell(place));
  if (cells.every(({ key }, at) => at === 0 || cells[at - 1]!.key < key)) {
    return cells;
  }
  cells.forEach((one) => one.dispose());
  return inOrder(places);
}

/**
 * Creates the decorations of the column.
 * @param hasPictures - Whether there is a place for the pictures of authors.
 * @param titleWidth - How many letters of a title there is room for.
 */
export function createColumnTypes(
  hasPictures: boolean,
  titleWidth: number,
): ColumnTypes {
  const { empty, ruleColor, widths } = PRESENTATION.commitColumn;
  const { left, width } = widths.picture;
  const titleFrom = widths.when + (hasPictures ? left + width : 0);
  const whole = titleFrom + titleWidth + widths.gap;
  const [room, when, ...others] = inOrder([
    { width: whole, text: empty },
    over(whole, 0, widths.when),
    ...(hasPictures ? [over(whole, widths.when + left, width)] : []),
    over(whole, titleFrom, titleWidth),
  ]);
  const title = others.at(-1);
  if (room === undefined || when === undefined || title === undefined) {
    throw new Error('the column has no cells');
  }
  return {
    ...{ room, when, title, ...(hasPictures && { picture: others[0]! }) },
    rule: vscode.window.createTextEditorDecorationType({
      isWholeLine: true,
      borderColor: new vscode.ThemeColor(ruleColor),
      borderStyle: 'solid',
      borderWidth: '1px 0 0 0',
      rangeBehavior,
    }),
  };
}
