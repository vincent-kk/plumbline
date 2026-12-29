import { HUNK } from '../../constants/hunk';
import type { LineDiff } from '../../types/history';
import { lineText } from './lineText';

/** Tells whether a head of a change is that of the change that holds a line of the new side. */
const holds = (head: string, line: number) => {
  const { to, added = '1' } = HUNK.exec(head)?.groups ?? {};
  const first = Number(to);
  return line >= first && line < first + Number(added);
};

/**
 * Finds a line in a patch without unchanged lines, where a head can be told from a text: every
 * line of a text has a sign before it.
 * @param line - The line on the new side, from 1.
 * @returns `undefined` when no change holds the line.
 */
export function parseLineDiff(
  output: Uint8Array,
  line: number,
): LineDiff | undefined {
  const lines = Buffer.from(output).toString('latin1').split('\n');
  const at = lines.findIndex((head) => holds(head, line));
  if (at === -1) {
    return undefined;
  }
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((text) => text.startsWith('@@ '));
  const change = end === -1 ? rest : rest.slice(0, end);
  const position = line - Number(HUNK.exec(lines[at] ?? '')?.groups?.to);
  const [removed, added] = ['-', '+'].map((sign) => {
    const text = change.filter((one) => one.startsWith(sign))[position];
    return text && lineText(Buffer.from(text.slice(1), 'latin1'));
  });
  return added === undefined
    ? undefined
    : { added, ...(removed !== undefined && { removed }) };
}
