import { columnsOf } from './columnsOf';
import { cutColumns } from './cutColumns';

/** The number of a pull request where GitHub puts it, such as ` (#18)`. */
const NUMBER_AT_END = / \(#\d+\)$/;

/**
 * Cuts a title as `cutColumns` does, but before the number of a pull request at its very end, which stays whole.
 * @param columns - The most that it takes, the number included. A number that leaves no room for anything else is cut like the rest.
 */
export function cutBeforeNumber(title: string, columns: number): string {
  const [number = ''] = NUMBER_AT_END.exec(title) ?? [];
  const room = columns - columnsOf(number);
  return room < 1 || columnsOf(title) <= columns
    ? cutColumns(title, columns)
    : cutColumns(title.slice(0, title.length - number.length), room) + number;
}
