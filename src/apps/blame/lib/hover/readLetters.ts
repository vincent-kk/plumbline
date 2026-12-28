import * as vscode from 'vscode';
import type { Letters } from '../../types/hoverCard';

/** A line height below this is a multiple of the letters' size, as VS Code reads its setting. */
const LEAST_PIXELS = 8;

/**
 * Reads the size of the letters of the editor, which its hovers have too.
 * @param document - Its language may have sizes of its own.
 * @param usualRatio - The height of a line in parts of that size when no setting names one.
 */
export function readLetters(
  document: vscode.TextDocument,
  usualRatio: number,
): Letters {
  const editor = vscode.workspace.getConfiguration('editor', document);
  const size = editor.get('fontSize', 12);
  const height = editor.get('lineHeight', 0) || usualRatio;
  const line = height < LEAST_PIXELS ? size * height : height;
  return { size, line: Math.round(line) };
}
