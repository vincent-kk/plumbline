import type { TextEditor } from 'vscode';
import type { LineSpan } from '#vscode/features/blame/types/lineSpan';

/** The lines an editor shows, from 0. */
export const visibleLines = ({
  visibleRanges,
}: Pick<TextEditor, 'visibleRanges'>): readonly LineSpan[] =>
  visibleRanges.map(({ start, end }) => ({ start: start.line, end: end.line }));
