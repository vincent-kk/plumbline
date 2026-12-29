import type { FunctionLink } from '#vscode/features/blame';

/** Reads the argument of the command that shows the history of a function, checked. */
export function readFunctionLink(args: unknown): FunctionLink | undefined {
  if (
    typeof args !== 'object' ||
    args === null ||
    !('uri' in args && 'line' in args && 'lastLine' in args && 'name' in args)
  ) {
    return undefined;
  }
  const { lastLine, line, name, uri } = args;
  const isMeant =
    typeof uri === 'string' &&
    typeof name === 'string' &&
    Number.isInteger(line) &&
    Number.isInteger(lastLine);
  return isMeant
    ? { uri, name, line: Number(line), lastLine: Number(lastLine) }
    : undefined;
}
