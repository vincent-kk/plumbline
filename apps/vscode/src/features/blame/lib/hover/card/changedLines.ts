import type { LineDiff } from '@plumbline/core/tools/blame-engine/history';
import type { Markup } from '#vscode/features/blame/types/markup';
import { codeLine } from '../markup/gates/codeLine';
import { markup } from '../markup/gates/markup';
import { joinMarkup } from '../markup/joinMarkup';
import { cutColumns } from '@plumbline/core/tools/safe-text';

/** Characters of a line that are looked at for each column that is shown. */
const LOOKED_AT = 4;

/**
 * What the commit did to the line, without the indent both sides share.
 * @param columns - The letters of a fixed width that fit in a row.
 */
export function changedLines(
  { added, removed }: LineDiff,
  columns: number,
): Markup {
  const sides = [
    ...(removed === undefined ? [] : [[markup`-`, removed] as const]),
    [markup`+`, added] as const,
  ].map(([sign, code]) => ({
    sign,
    code: codeLine(code.slice(0, LOOKED_AT * columns)),
  }));
  const indent = Math.min(...sides.map(({ code }) => code.search(/\S|$/)));
  const rows = sides.map(({ sign, code }) => {
    const shown = codeLine(cutColumns(code.slice(indent), columns - 2));
    return markup`${sign} ${shown}`;
  });
  const lines = joinMarkup(rows, markup`\n`);
  return markup`\`\`\`diff\n${lines}\n\`\`\``;
}
