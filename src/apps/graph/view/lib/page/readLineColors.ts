import { LINE_COLOR_COUNT } from '../../constants/sizes';
import { readableColor } from './readableColor';
import { readableInk } from './readableInk';

/** The theme's colors for lines, in an order in which those that follow each other differ most. */
const NAMES = ['blue', 'orange', 'green', 'purple', 'red', 'yellow'];
/** Of what is not committed, which is on no branch yet. */
const CHANGES = 'gray';

/** What the lanes are drawn with. */
export interface LaneInks {
  readonly back: string;
  readonly lines: readonly string[];
  /** Of what is not committed. */
  readonly changes: string;
  /** What a text is written in on each of the lines' colors. */
  readonly onLines: readonly string[];
}

/** Reads the colors of the present theme, as readable as a thin line needs. */
export function readLineColors(): LaneInks {
  const style = getComputedStyle(document.body);
  const read = (name: string) => style.getPropertyValue(`--vscode-${name}`);
  const back = read('editor-background');
  const text = read('foreground');
  // The lines pass over the ground of the details too, which is nearer to them than that of the rows.
  const raised = style.getPropertyValue('--raised');
  const lines = NAMES.slice(0, LINE_COLOR_COUNT).map((name) =>
    readableColor(read(`charts-${name}`), raised, text),
  );
  const changes = readableColor(CHANGES, raised, text);
  const onLines = lines.map((line) => readableInk(line, [back, text]));
  return { back, lines, changes, onLines };
}
