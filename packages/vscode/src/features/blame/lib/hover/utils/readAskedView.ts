import type { AskedView } from '#vscode/features/blame/types/hoverCard';

/** Reads the argument of the command that shows a hover again, checked. */
export function readAskedView(args: unknown): AskedView | undefined {
  if (
    typeof args !== 'object' ||
    args === null ||
    !('uri' in args && 'line' in args && 'commit' in args) ||
    !('isExpanded' in args && 'hasAllPulls' in args)
  ) {
    return undefined;
  }
  const { uri, line, commit, isExpanded, hasAllPulls } = args;
  return typeof uri === 'string' &&
    typeof line === 'number' &&
    Number.isInteger(line) &&
    typeof commit === 'string' &&
    typeof isExpanded === 'boolean' &&
    typeof hasAllPulls === 'boolean'
    ? { uri, line, commit, isExpanded, hasAllPulls }
    : undefined;
}
