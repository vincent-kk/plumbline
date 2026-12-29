import { unquoteCPath } from '#core/tools/blame-engine/lib/parse/unquoteCPath';
import { HUNK } from '../../constants/hunk';

/** git's name for the side that has no file. */
const NO_FILE = '/dev/null';

/** A path and a line from 1. */
interface Place {
  readonly path: string;
  readonly line: number;
}

/** Reads the path after `--- ` or `+++ `, without its `a/` or `b/` and the tab git may add. */
function pathOf(header: string): string | undefined {
  const text = header.slice(4).replace(/\t$/, '');
  const bytes = unquoteCPath(Buffer.from(text, 'latin1'));
  return text === NO_FILE || bytes === undefined
    ? undefined
    : Buffer.from(bytes).toString('utf8').slice(2);
}

/**
 * Reads where the followed line changed, from the head of a patch.
 * @param lines - The output after the commit's own line, as Latin-1.
 * @returns The place on each side that has the file; none when there is no patch, or no more of
 *   it than unchanged lines.
 */
export function parsePlace(lines: readonly string[]): {
  readonly before?: Place;
  readonly after?: Place;
} {
  const at = lines.findIndex((line) => line.startsWith('@@ '));
  // The hunk is that of the followed range, which may hold more lines than changed.
  const { from, to } = HUNK.exec(lines[at] ?? '')?.groups ?? {};
  const unchanged = lines.slice(at + 1).findIndex((line) => /^[-+]/.test(line));
  const before = pathOf(lines[at - 2] ?? '');
  const after = pathOf(lines[at - 1] ?? '');
  if (
    from === undefined ||
    to === undefined ||
    after === undefined ||
    unchanged === -1
  ) {
    return {};
  }
  return {
    ...(before && {
      before: { path: before, line: Math.max(1, Number(from) + unchanged) },
    }),
    after: { path: after, line: Number(to) + unchanged },
  };
}
