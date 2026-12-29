import type { LineEdit } from '@plumbline/core/tools/blame-engine';
import type { FunctionLink } from '#vscode/features/blame';

/** The first and the last line of something in a document, counted from 0. */
type Lines = Pick<FunctionLink, 'line' | 'lastLine'>;

/**
 * Moves lines along an edit of their document. Of an edit over one end of them, as many lines stay theirs as were
 * before, counted from the other end.
 * @returns Nothing when none is left, or when all of several were replaced at once: what stands there then may be
 *   anything.
 */
export function moveLines(
  { lastLine, line }: Lines,
  { inserted, removed, start }: LineEdit,
): Lines | undefined {
  const end = start + removed;
  const by = inserted - removed;
  if (start > lastLine) {
    return { lastLine, line };
  }
  if (end <= line) {
    return { lastLine: lastLine + by, line: line + by };
  }
  if (removed > 1 && start <= line && end > lastLine) {
    return undefined;
  }
  const first = start >= line ? line : Math.max(start, line + by);
  const last =
    end > lastLine + 1
      ? Math.min(lastLine, start + inserted - 1)
      : lastLine + by;
  return last < first ? undefined : { lastLine: last, line: first };
}
