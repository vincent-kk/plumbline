import type { LineLink } from '../../types/lineLink';

/**
 * Reads a link to a line, or what VS Code gives to a command of the menu of the line numbers, checked.
 * @returns The link, or `undefined` for anything else. A `commit` of another type names no
 *   commit of any line, so it is kept as text.
 */
export function readLineLink(args: object): LineLink | undefined {
  if ('uri' in args && 'lineNumber' in args && typeof args.uri === 'object') {
    // The menu of the line numbers counts from 1 and gives the URI as an object.
    const line = Number(args.lineNumber) - 1;
    return readLineLink({ uri: String(args.uri), line });
  }
  if (
    !('uri' in args && 'line' in args) ||
    typeof args.uri !== 'string' ||
    !Number.isInteger(args.line)
  ) {
    return undefined;
  }
  const link = { uri: args.uri, line: Number(args.line) };
  return 'commit' in args ? { ...link, commit: String(args.commit) } : link;
}
